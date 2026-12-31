import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  PutBucketCorsCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { v4 as uuidv4 } from "uuid";
import { initializeApp, cert, getApps } from "firebase-admin/app";
import { getStorage } from "firebase-admin/storage";

const PREFIX = "fixtergeek/";

const isDev = process.env.NODE_ENV === "development";

const S3 = new S3Client({
  region: "auto",
  endpoint: "https://fly.storage.tigris.dev",
});

// Cliente S3 para t3.storage.dev (mismo Tigris, diferente endpoint)
const S3_T3 = new S3Client({
  region: "auto",
  endpoint: "https://t3.storage.dev",
});

// es mejor configurarlo desde acá en vez dle control panel. (tiene prioridad el panel)
const setCors = async () => {
  const input = {
    Bucket: process.env.BUCKET_NAME,
    CORSConfiguration: {
      CORSRules: [
        {
          AllowedOrigins: ["*"],
          AllowedHeaders: ["*"],
          AllowedMethods: ["PUT", "DELETE", "GET"],
          MaxAgeSeconds: 3600,
        },
      ],
    },
  };
  const command = new PutBucketCorsCommand(input);
  return await S3.send(command);
};

export const fileExist = async (
  key: string,
  expiresIn = 3600,
  isAnimations: boolean = true
) => {
  return await S3.send(
    new HeadObjectCommand({
      Bucket: process.env.BUCKET_NAME,
      Key: isAnimations ? PREFIX + key : key,
    })
  )
    .then(() => true)
    .catch((err) => {
      console.error("FILE_MAY_NOT_EXIST", key, err.message);
      return false;
    });
};

export const getReadURL = async (
  key: string,
  expiresIn = 3600,
  isAnimations: boolean = true
) =>
  await getSignedUrl(
    S3,
    new GetObjectCommand({
      Bucket: process.env.BUCKET_NAME,
      Key: isAnimations ? PREFIX + key : key,
    }),
    { expiresIn }
  );

// Genera presigned URL para cualquier bucket de Tigris
export const getReadURLForBucket = async (
  bucket: string,
  key: string,
  expiresIn = 3600
) =>
  await getSignedUrl(
    S3,
    new GetObjectCommand({
      Bucket: bucket,
      Key: key,
    }),
    { expiresIn }
  );

// Genera presigned URL para buckets en t3.storage.dev
export const getReadURLForT3Bucket = async (
  bucket: string,
  key: string,
  expiresIn = 3600
) =>
  await getSignedUrl(
    S3_T3,
    new GetObjectCommand({
      Bucket: bucket,
      Key: key,
    }),
    { expiresIn }
  );

// Genera signed URL para Firebase Storage
export const getFirebaseSignedUrl = async (
  firebaseUrl: string,
  expiresInMs = 3600000 // 1 hora
) => {
  // Inicializar Firebase Admin si no está inicializado
  if (getApps().length === 0) {
    // Usar credenciales de variable de entorno (base64) o archivo local
    const credentialsBase64 = process.env.FIREBASE_CREDENTIALS_BASE64;
    let credential;

    if (credentialsBase64) {
      const credentialsJson = JSON.parse(
        Buffer.from(credentialsBase64, "base64").toString("utf-8")
      );
      credential = cert(credentialsJson);
    } else {
      // Fallback para desarrollo local
      credential = cert("/tmp/firebase-creds.json");
    }

    initializeApp({
      credential,
      storageBucket: "fixter-67253.appspot.com",
    });
  }

  // Extraer el path del archivo de la URL de Firebase
  // URL formato: https://firebasestorage.googleapis.com/v0/b/BUCKET/o/ENCODED_PATH?alt=media
  const match = firebaseUrl.match(/\/o\/([^?]+)/);
  if (!match) {
    throw new Error("Invalid Firebase Storage URL");
  }

  const filePath = decodeURIComponent(match[1]);
  const bucket = getStorage().bucket();
  const file = bucket.file(filePath);

  const [signedUrl] = await file.getSignedUrl({
    action: "read",
    expires: Date.now() + expiresInMs,
  });

  return signedUrl;
};

// Hosts de Tigris que llevan el bucket en el path (el resto es virtual-hosted).
const PATH_STYLE_HOSTS = ["fly.storage.tigris.dev", "t3.storage.dev"];

// Genera presigned URL dinámicamente desde cualquier URL de Tigris
export const getPresignedFromUrl = async (
  originalUrl: string,
  expiresIn = 3600
) => {
  const url = new URL(originalUrl);
  const pathParts = url.pathname.split("/").filter(Boolean);

  // Tigris sirve los objetos en dos estilos y ambos conviven en la DB:
  // path-style   → https://fly.storage.tigris.dev/<bucket>/<key>
  // virtual-host → https://<bucket>.t3.storage.dev/<key>
  // Si asumimos path-style siempre, en el segundo caso el primer segmento del
  // path se toma como bucket y la URL firmada apunta a un objeto inexistente.
  const isPathStyle = PATH_STYLE_HOSTS.includes(url.hostname);
  const bucket = isPathStyle ? pathParts[0] : url.hostname.split(".")[0];
  const key = (isPathStyle ? pathParts.slice(1) : pathParts).join("/");
  const rootHost = isPathStyle
    ? url.hostname
    : url.hostname.split(".").slice(1).join(".");

  const client = new S3Client({
    region: "auto",
    endpoint: `${url.protocol}//${rootHost}`,
    forcePathStyle: true,
  });

  return await getSignedUrl(
    client,
    new GetObjectCommand({ Bucket: bucket, Key: key }),
    { expiresIn }
  );
};

export const getImageURL = async (key: string, expiresIn = 900) =>
  await getSignedUrl(
    S3,
    new GetObjectCommand({
      Bucket: process.env.BUCKET_NAME,
      Key: PREFIX + key, // @TODO: update when prod beta
    }),
    { expiresIn }
  );

// borrame

export const getPutVideoExperiment = async () => {
  const key = "videos_experiment/" + uuidv4();
  await setCors();
  return await getSignedUrl(
    S3,
    new PutObjectCommand({
      Bucket: process.env.BUCKET_NAME,
      Key: key,
    }),
    { expiresIn: 3600 }
  );
};

export const getPutFileUrl = async (key: string) => {
  await setCors();
  return await getSignedUrl(
    S3,
    new PutObjectCommand({
      Bucket: process.env.BUCKET_NAME,
      Key: PREFIX + key,
    }),
    { expiresIn: 3600 }
  );
};

export const getRemoveFileUrl = async (key: string) => {
  await setCors();
  return await getSignedUrl(
    S3,
    new DeleteObjectCommand({
      Bucket: process.env.BUCKET_NAME,
      Key: PREFIX + key, // @TODO: update when prod beta
    }),
    { expiresIn: 3600 }
  );
};

export const getComboURLs = async (key: string) => ({
  putURL: await getPutFileUrl(key),
  readURL: await getReadURL(key),
  deleteURL: await getRemoveFileUrl(key),
});

// @todo: now is using prefix keys, we can improve
export const removeFilesFor = async (id: string) => {
  const posterDelete = await getRemoveFileUrl("poster-" + id);
  const videoDelete = await getRemoveFileUrl("video-" + id);
  await fetch(posterDelete, { method: "DELETE" });
  await fetch(videoDelete, { method: "DELETE" });
  return true;
};

/**
 * Borra todos los objetos bajo la carpeta de UNA grabación del club
 * (`fixtergeek/videos/club/<communityId>/<recordingId>/`: HLS, póster y storyboard).
 * El prefijo se arma aquí con dos ObjectId validados: no hay forma de pedir un nivel más arriba.
 * Devuelve cuántos objetos se fueron, o `null` si Tigris falló (quedan residuos: avisar).
 */
export const removeClubRecordingFiles = async (communityId: string, recordingId: string): Promise<number | null> => {
  const OBJECT_ID = /^[a-f0-9]{24}$/i;
  const bucket = process.env.BUCKET_NAME;
  if (!OBJECT_ID.test(communityId) || !OBJECT_ID.test(recordingId) || !bucket) return null;
  const prefix = `fixtergeek/videos/club/${communityId}/${recordingId}/`;
  let token: string | undefined, n = 0;
  try {
    do {
      const list = await S3.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: token, MaxKeys: 1000 }));
      const keys = (list.Contents ?? []).map((o) => ({ Key: o.Key! })).filter((o) => o.Key.startsWith(prefix));
      if (keys.length) {
        const out = await S3.send(new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: keys, Quiet: true } }));
        if (out.Errors?.length) throw new Error(`${out.Errors.length} objetos no se borraron (${out.Errors[0].Code})`);
        n += keys.length;
      }
      token = list.IsTruncated ? list.NextContinuationToken : undefined;
    } while (token);
    return n;
  } catch (e) {
    console.error("[tigris] no pude borrar", prefix, e instanceof Error ? e.message : e);
    return null;
  }
};

/** Texto de un archivo de UNA grabación del club (p. ej. `transcript.json`), o null si no está. */
export const readClubRecordingText = async (communityId: string, recordingId: string, name: "transcript.json"): Promise<string | null> => {
  const OBJECT_ID = /^[a-f0-9]{24}$/i;
  const bucket = process.env.BUCKET_NAME;
  if (!OBJECT_ID.test(communityId) || !OBJECT_ID.test(recordingId) || !bucket) return null;
  try {
    const out = await S3.send(new GetObjectCommand({ Bucket: bucket, Key: `fixtergeek/videos/club/${communityId}/${recordingId}/${name}` }));
    return (await out.Body?.transformToString()) ?? null;
  } catch {
    return null;
  }
};

/**
 * Carpetas de grabación de un espacio en Tigris (`fixtergeek/videos/club/<communityId>/<id>/`)
 * cuyo id ya no tiene fila: residuos de una subida que se quedó sin dueño (la fila se borró, el
 * arranque falló a medias). Se borran. Devuelve cuántas carpetas se fueron, o null si Tigris falló.
 */
export const sweepClubRecordingOrphans = async (communityId: string, loadKeep: () => Promise<Set<string>>): Promise<number | null> => {
  const OBJECT_ID = /^[a-f0-9]{24}$/i;
  const bucket = process.env.BUCKET_NAME;
  if (!OBJECT_ID.test(communityId) || !bucket) return null;
  const base = `fixtergeek/videos/club/${communityId}/`;
  const found: string[] = [];
  let token: string | undefined;
  try {
    do {
      const list = await S3.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: base, Delimiter: "/", ContinuationToken: token, MaxKeys: 1000 }));
      for (const p of list.CommonPrefixes ?? []) {
        const id = (p.Prefix ?? "").slice(base.length).replace(/\/$/, "");
        if (OBJECT_ID.test(id)) found.push(id);
      }
      token = list.IsTruncated ? list.NextContinuationToken : undefined;
    } while (token);
  } catch (e) {
    console.error("[tigris] no pude listar", base, e instanceof Error ? e.message : e);
    return null;
  }
  // Las filas se leen DESPUÉS de listar: una grabación que arranca mientras tanto ya tiene su fila
  // (se crea antes de que el transmisor suba nada) y no se confunde con un residuo.
  const keep = await loadKeep();
  const orphans = found.filter((id) => !keep.has(id));
  let n = 0;
  for (const id of orphans) if ((await removeClubRecordingFiles(communityId, id)) !== null) n++;
  if (orphans.length) console.log(`[tigris] residuos de grabación borrados en ${communityId}: ${n}/${orphans.length}`);
  return n;
};

// Los videos que Geek Studio manda a Facebook: Facebook los baja de una liga y después se borran.
const GEEK_POSTS = PREFIX + "geekstudio/publicar/";
export const geekPostFile = {
  put: (id: string) => getSignedUrl(S3, new PutObjectCommand({ Bucket: process.env.BUCKET_NAME, Key: `${GEEK_POSTS}${id}.mp4` }), { expiresIn: 3600 }),
  read: (id: string) => getSignedUrl(S3, new GetObjectCommand({ Bucket: process.env.BUCKET_NAME, Key: `${GEEK_POSTS}${id}.mp4` }), { expiresIn: 6 * 3600 }),
  size: async (id: string) => (await S3.send(new HeadObjectCommand({ Bucket: process.env.BUCKET_NAME, Key: `${GEEK_POSTS}${id}.mp4` })).catch(() => null))?.ContentLength ?? 0,
  /** Borra las copias de más de `hours` horas, sólo dentro de esa carpeta. */
  sweep: async (hours = 12) => {
    const list = await S3.send(new ListObjectsV2Command({ Bucket: process.env.BUCKET_NAME, Prefix: GEEK_POSTS }));
    const old = (list.Contents ?? []).filter((o) => o.Key?.startsWith(GEEK_POSTS) && o.LastModified && Date.now() - +o.LastModified > hours * 3_600_000).map((o) => ({ Key: o.Key! }));
    if (old.length) await S3.send(new DeleteObjectsCommand({ Bucket: process.env.BUCKET_NAME, Delete: { Objects: old, Quiet: true } }));
    return old.length;
  },
};

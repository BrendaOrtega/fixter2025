import { beforeEach, expect, test, vi } from "vitest";

const post = vi.hoisted(() => ({ findMany: vi.fn(), update: vi.fn() }));
vi.mock("~/.server/db", () => ({ db: { post } }));
import { publishDuePosts } from "../scheduled-posts.server";

beforeEach(() => vi.clearAllMocks());

test("sólo busca borradores con la hora cumplida y los publica con esa fecha", async () => {
  const at = new Date("2027-01-04T15:45:00Z"), now = new Date("2027-01-04T15:48:00Z");
  post.findMany.mockResolvedValue([{ id: "1", slug: "a", publishAt: at }]);
  expect(await publishDuePosts(now)).toEqual(["a"]);
  expect(post.findMany.mock.calls[0][0].where).toEqual({ published: false, publishAt: { lte: now } });
  expect(post.update).toHaveBeenCalledWith({ where: { id: "1" }, data: { published: true, createdAt: at, publishAt: null } });
});

test("sin pendientes no escribe nada", async () => {
  post.findMany.mockResolvedValue([]);
  expect(await publishDuePosts()).toEqual([]);
  expect(post.update).not.toHaveBeenCalled();
});

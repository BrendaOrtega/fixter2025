// La guía de integraciones se retiró el 1-ene-2027: su lugar lo ocupa Yivi. Las ligas de antes siguen llegando a algo útil.
import { redirect } from "react-router";

export const loader = () => redirect("/yivi", 301);

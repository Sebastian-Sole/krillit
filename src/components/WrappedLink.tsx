import Link from "next/link";
import { connection } from "next/server";
import { wrappedOpen } from "@/lib/wrapped";

/** The "Wrapped" nav link, shown once Wrapped has opened. */
export default async function WrappedLink() {
  await connection();
  return wrappedOpen() ? <Link href="/wrapped">Wrapped 🎁</Link> : null;
}

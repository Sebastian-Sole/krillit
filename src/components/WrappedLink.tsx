import Link from "next/link";
import { connection } from "next/server";
import { WRAPPED_NAME, wrappedOpen } from "@/lib/wrapped";

/** The Krill Roll nav link, shown once it has opened. */
export default async function WrappedLink() {
  await connection();
  return wrappedOpen() ? <Link href="/wrapped">{WRAPPED_NAME} 🍤</Link> : null;
}

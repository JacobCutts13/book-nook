import { list } from "@vercel/blob";

export function deletionMarker(owner: string) {
  if (!/^[a-f0-9]{64}$/.test(owner)) throw Error("Invalid learner owner");
  return "deleted/" + owner;
}

export async function accountDeleted(owner: string) {
  const prefix = deletionMarker(owner);
  const page = await list({ prefix, limit: 1 });
  return page.blobs.some(blob => blob.pathname === prefix);
}

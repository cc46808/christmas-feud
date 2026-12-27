// Skip O/0 and I/1 so the code is easier to read across a room.
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function newTVCode() {
  let code: string;
  do {
    code = Array.from(crypto.getRandomValues(new Uint8Array(4)),
      n => alphabet[n % alphabet.length]).join("");
  } while (!/[A-Z]/.test(code) || !/[0-9]/.test(code));
  return code;
}

// The database reserves a code atomically. A duplicate means try another one.
export async function allocateTVCode(reserve: (code: string) => Promise<string | null>) {
  for (let attempt = 0; attempt < 12; attempt++) {
    const code = await reserve(newTVCode());
    if (code) return code;
  }
  throw Error("Could not assign a TV code. Please try again.");
}

// Railway Function source for the 30 minute check (deployed as `followthrough-tick`,
// cron "17,47 * * * *", restart policy Never). Kept here so the code is public with the rest.
// Rings the Followthrough doorbell so the Sprite wakes and runs its checks
// (new mail, follow-ups, deadlines). Sends no data; the app ignores any body.
const url = Bun.env.FOLLOWTHROUGH_TICK_URL ?? "https://followthrough-b65ln.sprites.app/hooks/tick";

let lastError = "";
for (let attempt = 1; attempt <= 4; attempt++) {
  try {
    const res = await fetch(url, { method: "POST", signal: AbortSignal.timeout(60_000) });
    const text = await res.text();
    console.log(`attempt ${attempt}: HTTP ${res.status} ${text.slice(0, 200)}`);
    if (res.ok) process.exit(0);
    lastError = `HTTP ${res.status}`;
  } catch (err) {
    lastError = String(err);
    console.log(`attempt ${attempt}: ${lastError}`);
  }
  await Bun.sleep(10_000);
}
console.error(`doorbell not answered: ${lastError}`);
process.exit(1);

// Sends from the app's own AgentMail inbox through the gateway.
export function createMailer({ gateway }) {
  let inbox = null;

  async function inboxId() {
    if (inbox) return inbox;
    const me = await gateway.request('agentmail', 'GET', '/v0/auth/me');
    inbox = me.inbox_id;
    if (!inbox) throw new Error('The mail connector is not tied to one inbox');
    return inbox;
  }

  // The Idempotency-Key makes a repeated call send only once.
  async function send({ to, subject, text, idempotencyKey }) {
    const id = await inboxId();
    return gateway.request('agentmail', 'POST', `/v0/inboxes/${encodeURIComponent(id)}/messages/send`, {
      json: { to: [to], subject, text },
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
    });
  }

  return { send, inboxId };
}

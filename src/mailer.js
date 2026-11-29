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

  // Replies inside the existing conversation, so it stays in one thread.
  async function reply({ messageId, subject, text, idempotencyKey }) {
    const id = await inboxId();
    return gateway.request('agentmail', 'POST', `/v0/inboxes/${encodeURIComponent(id)}/messages/${encodeURIComponent(messageId)}/reply`, {
      json: { text, ...(subject ? { subject } : {}) },
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
    });
  }

  // Reading the inbox: a page of recent messages, and one message in full.
  async function list(limit = 50) {
    const id = await inboxId();
    return (await gateway.request('agentmail', 'GET', `/v0/inboxes/${encodeURIComponent(id)}/messages?limit=${limit}`))?.messages ?? [];
  }
  async function get(messageId) {
    const id = await inboxId();
    return gateway.request('agentmail', 'GET', `/v0/inboxes/${encodeURIComponent(id)}/messages/${encodeURIComponent(messageId)}`);
  }

  return { send, reply, list, get, inboxId };
}

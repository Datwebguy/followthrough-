# Database

SQLite file at `/home/sprite/followthrough/data/followthrough.db`, on the Sprite's persistent disk.
- Take a checkpoint before every migration.
- Migrations are numbered SQL files in `migrations/` and are applied in order at start-up.

## Tables

### users
| Field | Notes |
|---|---|
| id | primary key |
| name | |
| email | where notices go |
| notify_slack | 0 or 1 |
| created_at | |

### sessions
| Field | Notes |
|---|---|
| id | random token, stored hashed |
| user_id | |
| expires_at | |

### sign_in_links
| Field | Notes |
|---|---|
| token_hash | |
| user_id | |
| expires_at | 15 minutes |
| used_at | |

### cases
| Field | Notes |
|---|---|
| id | |
| user_id | |
| title | short, plain words |
| other_party | person or organisation |
| other_party_email | |
| category | subscriptions, refunds, payments, deposits, banking, insurance, deliveries, warranties, services, applications, correspondence |
| what_is_owed | money, refund, payment, response, decision, service or action, in words |
| amount | optional |
| currency | optional |
| status | needs_you, waiting, closed |
| follow_up_days | default 7 |
| agentmail_thread_id | |
| outcome | text when closed |
| amount_received | optional |
| created_at, updated_at, closed_at | |

### messages
| Field | Notes |
|---|---|
| id | |
| case_id | |
| direction | out or in |
| from_addr, to_addr, subject | |
| text | extracted_text for incoming mail |
| explanation | plain-language summary for incoming mail |
| agentmail_message_id | unique |
| held | 1 if Agent Armor held it |
| at | |

### drafts
| Field | Notes |
|---|---|
| id | |
| case_id | |
| kind | first, reply, follow_up |
| subject, body | |
| reason | why the agent suggests it, in plain words |
| status | pending, approved, sent, rejected |
| idempotency_key | unique |
| agentmail_draft_id | |
| created_at, decided_at | |

### deadlines
| Field | Notes |
|---|---|
| id | |
| case_id | |
| label | for example "Bank dispute window closes" |
| due_at | |
| source | user, or a rule for the category, recorded so it can be explained |
| warned_at | |

### evidence
| Field | Notes |
|---|---|
| id | |
| case_id | |
| box_file_id | |
| name | |
| added_at | |

### events
| Field | Notes |
|---|---|
| id | |
| case_id | |
| kind | created, draft_ready, approved, sent, reply_in, follow_up_ready, deadline_warned, closed |
| detail | |
| at | |

### settings
| Field | Notes |
|---|---|
| key, value | AgentMail inbox ID, Box root folder ID, connector IDs. These are IDs, not secrets. |

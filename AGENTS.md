# Shared conversation protocol

Kilo, Antigravity, and Codex use the local MCP server named `shared-brain` as their common project memory.

1. At the start of every new task, call `brain_resume` before planning or editing. When the user says "continue", "tiếp tục", or changes agent, resume the active thread and continue from its `nextStep` and `openTasks`.
2. Treat the user's newest message as authoritative if it conflicts with an older checkpoint.
3. After meaningful work, before a handoff, or before ending a task, call `brain_checkpoint`. Record a concise summary, current goal, decisions, open and completed tasks, important artifact paths, and the exact next step.
4. Use `brain_append` only for an exact message that materially changes the task. Routine chat belongs in the host conversation, not the shared brain.
5. Use `brain_new_thread` for a genuinely separate project conversation and `brain_set_active_thread` when switching workstreams.
6. Never store passwords, API keys, access tokens, private keys, or other credentials in the shared brain. Do not claim that raw private host transcripts are synchronized; continuity comes from explicit messages and checkpoints.

Keep checkpoints compact so all agents can resume them without wasting context tokens.


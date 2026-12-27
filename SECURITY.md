# Security Policy

## Supported versions

| Version | Supported |
| --- | --- |
| 4.x | Yes |
| 3.x | No |
| 2.x | No |
| 1.x | No |

## Reporting a vulnerability

Please use GitHub's private vulnerability reporting for this repository:

<https://github.com/sorbte/dsh-session-archive-delete/security/advisories/new>

Do not open a public issue for an undisclosed vulnerability. Include the affected version,
the DSH version, reproduction steps, and the expected impact.

## Scope notes

- **The deletion is irreversible.** A bug that deletes the wrong directory, deletes without
  confirmation, or reports success for a Session that still exists is a security-relevant
  defect, not a cosmetic one.
- The route is an exact fetch route on the shared `/api` channel: owner peers only, on top
  of the normal browser cookie authentication. Anything that lets a non-owner principal
  reach it, or that lets a request delete a Session other than the validated archived target
  (and its descendants under DSH's deletion contract), is in scope.
- Session ids are validated before they reach the Workspace registry or filesystem. The
  registry's deletion path resolves and validates the Session's stored artifacts, and the
  idle-live direct fallback validates the Session's own JSONL directory (id-named directory,
  not a link, no subdirectory, at least one Session log) before removing it. Symlink,
  junction and path-traversal tricks that defeat those checks are in scope.
- The plugin keeps no state outside the Session store and DSH's own bookkeeping, sends
  nothing off the machine, and handles no credentials. A report about data leaving the host
  would be a different plugin.
- Never paste a real session log, a session id, or a private path you do not intend to share
  into a public issue.

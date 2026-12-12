# Sectioned hero run, first launch: INTERRUPTED before completion

This run directory is incomplete. The sectioned pipeline was killed by an
agent-service restart on the local machine while the timeline section call
was in flight. This is an infrastructure interruption, not a model result:
no score exists for this launch and none is claimed.

What completed before the interruption (per runs/live-ledger.jsonl,
promptVersions dossier-sectioned-contradictions-v1 and
dossier-sectioned-contradictions-v1-repair):

- Contradictions, first attempt: latency 472,298 ms; in=858,486,
  out=17,023, cached=858,368, reasoning=15,063 (88.5% of output).
  Substantive content, but INVALID: every contradiction carried an empty
  citations array (21 validation errors). Raw response preserved in
  section-contradictions-raw.json.
- Contradictions, repair retry (validation errors appended to the
  prompt): latency 193,823 ms; in=858,809, out=15,095, cached=0,
  reasoning=11,425 (75.7% of output). VALID, 18 contradictions. Raw
  response preserved in section-contradictions-repair-raw.json.
- Timeline call was in flight when the process died; no response, no
  ledger entry, nothing persisted.

The run was relaunched in full as the next savant-live run directory;
the completed sectioned result lives there.

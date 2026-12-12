# App (Lane D)

STATUS: specification only. No UI code exists in this repo yet; the engine,
harness, corpora, and run evidence ship first, and these screens are the
build order for the front end when it lands. Nothing here should be read as
a running application.

Screens, in build order, to be built against real run outputs:

1. Command Brief (Roof Commander layer): fleet state, stuck claims, money owed.
2. Pipeline Board: claims as cards in stages.
3. Claim Story (QuickClaims layer): one claim, whole truth, citation-linked.
4. Dossier Review: the Whole-File Pass output with verified citations and the
   ground-truth score.
5. Review Queue (1line gate layer): approve, edit, decline with reason capture.
6. Project and Tasks: the claim as a project, tasks from claim state.
7. Library: every document with ID, version, anchors, token count, pack manifest.
8. Savant vs RAG: identical questions, identical scorer, side by side.
9. Run Ledger: pack hash, tokens, cached share, cost, latency, score per run.

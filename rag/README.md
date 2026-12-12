# RAG baseline

The control group. This is a real, working retrieval pipeline, kept in the
repo so the Whole-File Pass has something honest to beat in public: same
question set, same scorer, same claim file.

- `chunk.ts` - fixed-size chunks (1,200 chars) with docId + anchor metadata.
- `bm25.ts` - the in-repo BM25 retriever.
- `questions.ts` - the dossier question set both pipelines answer.
- `answer.ts` - assembles retrieved chunks into answers the scorer can grade.

Run it with `npm run pipeline:rag` (add `CORPUS=v3` for the v3 file). Its
structural failure modes are the finding: it finds a contradiction only when
both sides happen to co-retrieve, and it cannot find missing evidence at all,
because every missing item is referenced somewhere and a reference masquerades
as presence. Current scores are in [../comparison.md](../comparison.md).

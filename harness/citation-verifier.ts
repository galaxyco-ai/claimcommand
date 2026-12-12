// Citation verifier: real implementation lives in ./citations.ts
// (integrated from the Lane B engine). Every dossier assertion must cite a
// docId, an anchor, and a verbatim quote; assertions whose quotes do not
// exist verbatim in the source are struck and counted.
export { verifyCitations } from "./citations.js";
export type {
  SourceDoc,
  StruckAssertion,
  CitationVerification,
} from "./citations.js";

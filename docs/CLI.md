# Command-line interface (alpha.10 candidate)

The CLI is a local, review-only wrapper of the existing SDK. It does not infer authorized regions, rewrite files, enable network services, execute external providers, or install dependencies automatically. Use Node.js >=22.12.

After the verified release exists, install the exact tarball and pinned providers in your consumer project:

    npm install ./procurement-writing-engine-0.1.0-alpha.10.tgz harper.js@3.2.0 virastar@0.22.1 @textlint/kernel@16.1.3 @textlint/textlint-plugin-text@16.1.3
    npm exec -- pwe --version
    npm exec -- pwe doctor
    npm exec -- pwe providers

Only install dictionary-fa@2.0.0 if its license and use are acceptable, then explicitly enable it using --dictionary. The default English profile includes the reviewed Textlint policies; --no-policies explicitly disables those policies. Providers are initialized only for languages declared in admitted prose. Doctor checks module resolution, not provider functionality, versions or security qualification.

## Input

The operator or authorized host must provide a UTF-8 JSON document with a complete, authoritative region map. Offsets are half-open UTF-16 indices, not Unicode code points or bytes. Every range must be contiguous and grapheme-aligned. Example (synthetic only):

    {"snapshotId":"synthetic:1","text":"Please send teh quotation. ABC999","regions":[{"start":0,"end":27,"kind":"prose","language":"en"},{"start":27,"end":33,"kind":"protected"}]}

    npm exec -- pwe review document.json --format json

Pass - instead of a filename to read UTF-8 JSON from stdin. Files are read-only; non-regular files and malformed or oversized input are rejected. The input byte limit is 256 KiB; the existing SDK imposes additional text and region limits. No automatic region inference is provided. Protected text never reaches providers.

## Output and exit codes

The only review output format is JSON. A report contains status, findings, diagnostics, snapshotId and apply:false. Review never modifies the input. Errors use generic diagnostic messages on stderr without echoing source text or paths.

| Code | Meaning |
| --- | --- |
| 0 | Complete review, no findings; or successful informational command |
| 1 | Complete review, findings require human review |
| 2 | Review incomplete, blocked, busy or cancelled |
| 64 | Invalid CLI arguments |
| 65 | Invalid or inaccessible input |
| 69 | Required local provider unavailable |
| 70 | Unexpected CLI failure |

Findings contain authorized prose excerpts. Keep output private, avoid shared logs and CI artifacts for real procurement documents, and revalidate source identity before using suggestions. A complete report is not proof of semantic correctness. Do not pipe findings to an automatic apply tool.

No external process containment or production host authorization is added by this CLI. Optional SDK Node transports remain separate and unqualified. Provider code runs in the CLI process; synchronous code is not sandboxed. The operator owns OS-level resource limits and cancellation. See SECURITY.md.

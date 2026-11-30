# Jupiter frontend release provenance

Jupiter production reported module SHA-256 `7617734c602abfc4027723f2160d1e36d6816f1ae71d5a6f4c541113471306b8`. The reviewed and installed test gzip is `b6c9ddcb37d00547d03f9c0bab268f0537dbb1404297c7a19ab365410f7fe7d9`. Production was accepted under its observed digest. [Production gate](README.md)

## What is established

Certificate v2 verification against the IC root succeeded for the same nine tracker assets on the test origin, production principal gateway and production custom domain. All nine matched byte for byte. They include the tracker HTML, stylesheet, metrics stylesheet, logo, entry JavaScript and the four imported JavaScript chunks. These bytes include the configuration used by the inspected tracker code. The root HTML was also certified. Its production token was `frontend-266631c9b79b`, versus `frontend-nexus-2a4cfa807fa3` on the reviewed build. Replacing only those tokens produced identical root HTML SHA-256 hashes. [Certified assets and normalized root hashes](jupiter-certified-asset-graph.json)

There are no source differences between the reviewed runtime and the owner's maintained merge `7007d01882c75fd7a6a6fa399f05057fa1ed2d8d` in the frontend tree, lockfiles, pinned Rust toolchain, tracked canister mapping or frontend build script. This comparison establishes what is in Git. [Maintained merge](https://github.com/aodl/JUPITER_FAUCET_SUITE/commit/7007d01882c75fd7a6a6fa399f05057fa1ed2d8d)

## Reproduction and limits

A clean local build at that merge using the default procedure generated `frontend-a343379be66c` and gzip SHA-256 `b02cfd38fede87291069d35043b52877def65f8ba5c23baed1023d6937e9f208`. In the same local worktree, pinning the reviewed source epoch and varying only the asset token produced these artifacts:

| Asset token | Raw Wasm SHA-256 | Gzip SHA-256 |
| --- | --- | --- |
| Reviewed token | `0fdfcb92e9f541bce70df797a21ca1db76233ceb5606397fa0e2166a823c53ce` | `6d2b45c0bbc24b3cfb9aff3acfb45fd433e840cd40754c4e03a06c259856dc7a` |
| Observed production token | `30d9b4924da40c627537ceacc246b5aeb50ef66a071b81eb72ff4224252da0c2` | `5878191b777e86c7b458ae641e4e080e9600068248e26fb50602358e3b9484bf` |

The experiment used Rust and Cargo 1.94.1, Node 24.15.0, npm 11.12.1 and ic-wasm 0.11.0. The token alone can change the full artifact digest, but substituting the observed token did not reproduce the owner-installed module. The default build token is computed from frontend and build inputs. The exact owner-side Wasm, build command, environment, toolchain and compression inputs are required to attribute the remaining byte differences. The certified tracker evidence establishes parity for the inspected assets. It does not establish whole-module reproducibility or a tracker functionality difference.

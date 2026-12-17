# Rebound project guidance

## Wallet checkout acceptance

- Implement and validate wallet checkout on Stellar Testnet first. Use the actual Freighter integration and real on-chain Stellar transactions for end-to-end acceptance. Record the network and public funding and payment hashes, and verify settlement independently. Simulations, mock payments, and fixture data can support unit tests only.
- Keep wallet approval in Freighter. Never ask for, export, print, or commit a wallet seed or secret key. Do not move real funds, submit to Mainnet, obtain paid services, or bypass wallet signatures. If owner approval or outside access is required, finish independent work and state exactly what is still needed.
- Treat post-quantum approval and a zero-knowledge proof as separate checkout controls. Verify Stellar capabilities against primary documentation, state each control's exact property and trust boundary, and test both positive and negative cases. State where verification runs. Keep unfinished features and missing live acceptance visible.
- Commit and push tested features to the existing GitHub origin on feature branches. Stage only intended files. Keep credentials, local data, and unrelated changes out of commits. Keep the default branch unchanged and avoid force pushes, pull requests, and merges unless requested. Report the branch, commit SHA, and actual checks.

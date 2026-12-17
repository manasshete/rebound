# Rebound • v2
## End-to-end build plan • Stellar Hacks Full Orbit • December 2026

**Product promise** — Give an agent a budget, interrupt it immediately after a purchase, then restart it. It should finish the job with one verified charge or pause with an honest explanation of what remains unknown.

**First customer** — Developers operating research agents that buy data from multiple paid APIs. Their problem is a worker restart between a successful payment and a usable result. They need to know whether to retry, wait, or intervene.

**Submission target** — December 28, 18:00 IST. The supplied listing shows December 30, 01:30 IST as the deadline. Check the live rules and deadline on day one and again before submitting. Assume one full-time builder, twelve build days starting December 17, Testnet only, and no paid external service required for the judge walkthrough. December 29 is contingency time.

### 1. What ships

| Priority | User outcome | Evidence |
|---|---|---|
| P0 | Freighter onboarding and safe fund return | Section 7.4–7.6 owner walkthrough and W01–W07 |
| P0 | Responsive landing page and console | Section 7.1–7.3 and U01–U05 |
| P0 | An owner delegates a limited Testnet budget and can freeze future purchases | Policy view, unauthorized transfer test, signed owner action where supported |
| P0 | An agent makes a real x402 purchase and generates a sourced report | 402 challenge, facilitator settlement, explorer link, saved report |
| P0 | A lost response and hard worker restart recover the same purchase | Durable order, original transaction, matching response digest, one merchant credit |
| P0 | Concurrent requests, an excessive quote and unknown settlement fail safely | Runnable negative tests and visible reasons |
| P0 | A judge can reproduce the story without a wallet or model key | Hosted sandbox plus seeded local replay with distinct mode labels |
| P1 | Another developer can adopt the purchase API | Typed package, example agent, provider adapter, integration guide |
| P1 | A second provider takes over before authorization | Force provider A offline and show a policy-checked quote from B |
| P2 | Escrow, arbitrary agent frameworks, MCP, trustline sponsorship and multi-asset routing | Defer until all P0 evidence exists |

**Scope decision** — The first release uses one fixed-price, read-only dataset purchase per mission. One provider supports durable receipts and result retrieval. A second provider is optional. Do not promise refunds, universal result recovery or global exactly-once delivery. A successful transfer does not prove that a result was delivered or correct.

### 2. The reference mission

A founder asks the agent to compare five transcription APIs for 1,000 minutes per month, rank the cheapest eligible options and cite the source rows. Use a small, versioned catalog of fictional vendors with explicit demo pricing. The agent chooses the relevant catalog tool, purchases the snapshot, computes monthly totals with deterministic code, then explains its recommendation. The report shows the dataset version and assumptions. Real pricing data is optional and must include sources and dates.

| Setting | Demo value |
|---|---|
| Mission allowance | 1.00 Testnet USDC, one dedicated account per active mission |
| Per-purchase ceiling | 0.25 USDC |
| Approved quote | 0.10 USDC, fixed asset contract and recipient |
| Rejected quote | 0.40 USDC, denied before signing |
| Expected outcome | One 0.10 transfer, 0.90 remaining allowance, one saved report |
| Authority | One merchant, one asset, one session key with expiry, revocable by owner |
| Fee accounting | Show facilitator XLM fees separately from the USDC budget |

**Agent boundary** — Expose list_catalogs, request_purchase, get_purchase and build_report. The model selects a tool and explains a choice. The coordinator assigns the order ID, computes totals, checks policy and owns every payment transition. Never let model output set a signing key, destination, asset, payment ID, arbitrary URL or bypass flag. Provide a scripted planner using the same tools for deterministic tests. Label scripted runs clearly. Record at least one genuine model-driven run.

### 3. Architecture and trust boundaries

~~~text
Owner / judge → Web console → Coordinator API → PostgreSQL
                                  ↑                ↕
                           Agent worker ← durable jobs
                                  ↓
                        Purchase coordinator → isolated signer
                                  ↓
                         x402 resource server → facilitator → Stellar Testnet
                                  ↓                  ↓
                          Durable results      Settlement records
                                  ↑                  ↓
                          Recovery worker ← Stellar RPC
~~~

Use a TypeScript monorepo, Next.js for the console, a Node API and worker, PostgreSQL for state and jobs, Rust for the Soroban account, and a separate provider process. Share one database instance in development with separate schemas and credentials. Recover through the provider API, never by reading its private tables. Use locked dependencies and record the working versions in the repository. Run the facilitator separately from the crashable agent.

| Component | Owns | Must never do |
|---|---|---|
| Console | Create mission, show timeline, request freeze and recovery | Hold session secrets or display unconfirmed settlement as paid |
| Coordinator | Canonical intent, budget reservations, durable state machine | Generate a fresh purchase on a timeout |
| Signer | Validate policy and sign a bounded authorization | Accept raw transactions or unrestricted model input |
| Provider | Quote, verify authorization, persist result and expose authenticated recovery | Recompute a billable job when replaying a receipt |
| Facilitator | Verify and submit payment, expose settlement evidence | Assume the client transaction hash is the final hash |
| Reconciler | Verify ledger evidence and restart pending work | Release funds based only on elapsed wall time |
| Agent | Choose tools and synthesize the report | Read private keys, payment proofs or database credentials |

### 4. First technical gate — prove the payment rail

Complete this vertical slice before building the dashboard.

1. Check the official rules, active Testnet endpoints, supported facilitator networks, supported token contract and SDK versions. Confirm Rust, WASM target, Stellar CLI, Node, package manager and PostgreSQL. On this workstation the initial PATH check found Node and Cargo but no Stellar CLI.
2. Create distinct disposable Testnet owner, payer, merchant and facilitator identities. Verify the merchant can receive the chosen asset. Record network, passphrase, issuer, contract, addresses and initial balances without secrets. Use a clearly named demo token only if supported and label the substitution everywhere.
3. Run a minimal resource server. GET a protected snapshot, inspect its 402 terms, validate them, sign, send the payment header, verify settlement and fetch the resource. Save a redacted trace and the actual settlement hash. Confirm the recipient's balance change.
4. Test the same flow from a Soroban custom account using a delegated key. Validate that the selected client can produce contract credentials and the facilitator can simulate and settle them. Test one accepted spend and one rejected spend using the actual transfer path.
5. Test whether the provider can retrieve the final settlement reference after losing the response. Prefer a controlled facilitator adapter that durably records the final envelope hash before submission and exposes lookup by original authorization digest. If using a hosted facilitator without lookup, scope the demo crash to after the provider has durably recorded settlement. Earlier ambiguous failures must pause.
6. Save the evidence in docs/compatibility.md with the exact failure boundary. Timebox custom-account integration to the end of day two.

**Why this gate matters** — Stellar x402 exact uses a signed token transfer. A facilitator may rebuild the outer transaction. A custom pay() call on a vault is not interchangeable with that transfer. The x402 payment identifier helps cooperating servers deduplicate requests. It is not a network-enforced business order ID.

**Plan A** — A funded Soroban custom account verifies its delegated session signature in __check_auth. Require exactly the supported token transfer context, expected sender, positive amount, approved recipient, valid session and remaining cumulative allowance. Reject unexpected authorization contexts. Update spent in the same transaction as the transfer. Prove failure rollback and revocation through integration tests. Owner-only setup and freeze require owner authorization. Cover session rotation, contract storage lifetime and expiry.

**Plan B** — Use a dedicated, minimally funded Testnet G-account and an isolated server signer for x402. Enforce limits in the signer and database. Describe this as server-enforced, including the risk of signer compromise. A standalone Soroban policy demo does not count as enforcement on this path. If necessary retain only the G-account flow and prioritize real settlement plus restart recovery.

**Fallback boundary** — If standard x402 cannot settle at all, ship direct Testnet token transfer against a cooperating provider, persist the signed transaction hash before submission, and label the adapter experimental. Never present a mock payment as live x402.

### 5. Purchase and recovery protocol

**Identity** — The coordinator creates a stable mission ID and step key such as catalog-v1. Enforce uniqueness on the pair. Generate a random 32-character payment identifier once and persist it before any outbound paid request. Bind it to a canonical digest of tenant, mission, step, provider, endpoint, method, normalized parameters, snapshot version, amount in base units, asset, network and recipient. Keep a separate digest for the signed authorization. A changed request under the same identifier is a conflict.

**Normal flow**

1. Create a mission, snapshot its policy, and enqueue the agent job in one database transaction. Reload the current freeze and expiry state at signing time.
2. Query the allowlisted endpoint without payment. Validate the 402 terms against the configured network, recipient, asset, maximum price, expiry and supported scheme. Reject redirects to unknown origins. Require the participating provider's recovery capability for the guaranteed demo path.
3. Lock the mission budget row. Reuse any existing purchase for the step. Check available funds, reserve once, write the intent and enqueue the next action atomically. Never hold a database lock during a network request.
4. Ask the signer for a bounded authorization. Persist protected authorization material and its digest before sending it. Mark the order in flight before network I/O. After that point, a crash means the authorization may already have been used.
5. Provider authenticates the client, binds the identifier to its request digest, creates one durable order and serializes duplicate requests. Prepare the immutable read-only response privately before settlement. Store the response digest and snapshot version. Do not release paid content yet.
6. Verify and settle via the facilitator. Persist the final hash and ledger evidence before returning the paid resource. The provider must keep a pending state if it cannot confirm the outcome. Duplicate requests read the same order.
7. Reconciler checks the successful transaction and matching token transfer event, network, source, recipient and amount against the original order and facilitator reference. Enforce one settlement attribution per transaction and event index. Balance differences alone are insufficient.
8. Move reserved funds to spent exactly once. Fetch and validate the result against the stored digest and expected schema. Save it before acknowledging the job. Generate the report from the stored result. Report generation retries never return to the purchase step.

**State machine**

| State | Durable fact | Permitted next action |
|---|---|---|
| QUOTED | Valid terms, no funds committed | Reserve or deny |
| DENIED | Policy failed before signing | Show reason, no payment |
| RESERVED | Funds held, no dispatched proof | Sign or release if proven unused |
| AUTHORIZED | Proof stored privately | Dispatch once under a worker lease |
| IN_FLIGHT | Dispatch may have happened | Query provider or facilitator |
| UNKNOWN | Final outcome unproven | Hold reservation, reconcile, then request review |
| SETTLED | Matching transfer confirmed | Book spend once and retrieve result |
| DELIVERED | Valid result durably stored | Resume report generation only |
| COMPLETE | Report saved | Replay report and receipt |
| FAILED_UNPAID | Proof cannot settle and no matching payment occurred | Release reservation, require fresh approval for changed terms |
| REVIEW | Missing evidence or paid but undelivered | Preserve paid or reserved status, explain next evidence needed |

**Crash behavior**

| Fault injected | Recovery | Pass condition |
|---|---|---|
| Agent dies before dispatch | Lease expires, resume saved job | One authorization dispatched |
| Provider stores settlement, response disappears | Fetch order and result using authenticated lookup | Same receipt and payload, no fresh signature |
| Facilitator submits, provider dies before saving hash | Recover final hash from durable facilitator lookup, otherwise hold | No speculative retry |
| RPC returns NOT_FOUND or is unreachable | Retry read-only lookups at 1, 2, 4, 8, 16 seconds with jitter, then REVIEW | Reservation stays held |
| Two workers race | Unique mission step, row lock, lease fencing and provider deduplication | One merchant credit |
| Result invalid after settlement | Keep spend booked, request original result, raise dispute if unavailable | No automatic second purchase |
| Provider changes price or recipient | Reject altered terms and show diff | No silent approval |
| Owner freezes mission | Block new signatures, reconcile outstanding proofs | No claim that an issued proof was cancelled |

Never authorize a replacement merely because a timer expired. A failed outer transaction may leave an authorization usable. Require conclusive evidence of nonpayment and unusable authorization before releasing an uncertain reservation. When evidence is unavailable, retain REVIEW. Provider failover is permitted only before a payable authorization exists or after proven nonpayment and explicit clearance.

### 6. Data model and interfaces

Use integer base units throughout, serialized as decimal strings at API boundaries. For seven-decimal USDC, 0.10 is 1000000 units. Verify asset precision at setup. Keep XLM fees separate.

| Table | Essential fields and constraints |
|---|---|
| missions | id, tenant, owner, account, cap, reserved, spent, frozen, policy_version, expiry, status. Nonnegative balances and spent + reserved ≤ cap |
| policies | version, asset, network, recipient list, per_call_limit, signer_id, expiry. Immutable revisions |
| orders | id, mission_id, step_key, payment_id, request_digest, amount, terms, state, version, created_at. Unique mission + step and unique payment_id |
| attempts | order_id, auth_digest, encrypted_proof_ref, expiry_ledger, dispatch_state, facilitator_ref. Unique auth_digest |
| settlements | order_id, network, tx_hash, event_index, ledger, amount, verified_at. Unique order and unique network + hash + event |
| results | order_id, content_digest, snapshot_version, encrypted_object_ref, validated_at. One final result per order |
| journal | order_id, transition_id, reserved_delta, spent_delta, reason. Unique transition_id, append only |
| jobs | job_key, run_after, lease_until, fencing_token, attempts, status. Unique job_key |
| events | mission_id, sequence, type, public_details, timestamp. Unique mission + sequence |
| provider_orders | authenticated_buyer, payment_id, digest, settlement_ref, status, snapshot_ref, content_digest. Unique buyer + payment_id |

**Accounting example** — Start with 1.00 available. Reserve 0.10, leaving 0.90 available. During uncertainty retain 0.10 reserved. Once settled, reduce reserved to zero and increase spent to 0.10 in the same transaction. Result replay changes neither balance. A duplicate ledger event is a no-op. Rebuild totals from the journal in tests.

**API contract**

| Route | Behavior |
|---|---|
| POST /missions | Accept task and policy preset, require client idempotency key, return mission ID |
| POST /missions/{id}/steps/{key}/purchase | Internal tool, resolve provider from registry, return order ID and state |
| GET /missions/{id} | Return balances, current state, steps, evidence and allowed actions |
| GET /missions/{id}/events | Server-sent events with sequence-based reconnect |
| POST /missions/{id}/freeze | Authenticated owner action, distinguish local freeze from confirmed chain revocation |
| POST /orders/{id}/reconcile | Trigger evidence lookup only, cannot initiate payment |
| GET /catalog/{version} | Provider x402 challenge and paid result |
| GET /receipts/{paymentId} | Provider extension, authenticated buyer only, return pending, settlement or saved result |
| POST /sandbox/{id}/faults | Isolated demo instance only, allowlisted fault names, single-use triggers |

Return 202 for ongoing work, 403 for policy denial, 409 for conflicting intent, and 422 for malformed terms. Reserve HTTP 402 for the payment challenge. Use session-bound authorization for every mission and receipt. Possession of a payment identifier alone grants no access.

### 7. Product experience

**Start** — A single task prompt, budget, per-purchase limit, provider, network badge and run button. Provide a preset mission. Explain what the agent may purchase before starting.

**Mission console** — Show available, reserved and spent balances above an ordered event timeline. Each timeline row states what happened, what evidence exists and what the system will do next. Use labels as well as colors. Distinguish pending settlement from paid but awaiting data. Put the report and receipt in a side panel. Display the actual transaction link, recipient, asset, amount, ledger, order ID and result digest.

**Failure lab** — Three controls for the public demo. Drop the next paid response and terminate the dedicated agent worker, launch a duplicate request, or return an excessive quote. Add a fourth read-only uncertainty scenario if time permits. Scope all faults to the current sandbox. A supervisor restarts only the disposable worker. Do not expose shell access or a generic process-kill endpoint.

**Evidence view** — Show original and recovered order IDs, transfer count, provider settlement count, receipt hash and final balance. Allow a redacted JSON receipt download. Live Testnet, recorded replay and scripted planner badges must stay visible. Show unavailable data as unknown, never zero.

#### 7.1 Visual direction and branding

**Rebound** • “Recover the result. Pay once.” Use this line alongside the qualification “For supported providers. Uncertain payments pause for review.” Make the verified receipt the visual focus. Avoid fictitious savings, live counters without evidence and generic crypto artwork.

- Draw a custom mark on a 24 × 24 grid. A violet path bends back at a broken connection, ending in a check. Pair it with a medium-weight Rebound wordmark. Deliver SVG lockup, standalone favicon and monochrome version. Keep one quarter of the icon width clear on all sides.
- Use Geist Sans for navigation, headings and prose. Use Geist Mono with tabular numerals for balances, ledger numbers, hashes and event times. Self-host with system fallbacks. Hero 56/60 desktop and 36/40 mobile, page title 32/40, section title 20/28, body 16/24, metadata 14/20.
- Use a graphite base #0B0C10, panels #15171E, raised menus #20232C, subtle dividers #343844, primary text #F5F6FA and secondary text #AEB5C4. Buttons use #6842D9 with white text. Focus and links use #B7A3FF. Verified uses #52DFAC, pending recovery #FFC46B and blocked #FF8E98. Pair every color with an icon and verb. Check each actual foreground/background combination before release.
- Use a 4 px spacing unit, 16 px control gaps, 24 px panel padding, 12 px card radius and 8 px input radius. Active controls need a visible border or filled surface. Use inline line icons, minimal shadows and one primary action per panel.
- Build reusable AppShell, ModeBadge, WalletMenu, Amount, PolicySummary, SigningReview, PaymentTrace, EventTimeline, ReceiptDrawer, FaultControl and StateNotice components. Back them with fixtures for loading, empty, pending, confirmed, denied, unavailable and review states before connecting live data.

#### 7.2 Landing page and screen map

**Landing page /** — At 1440 px use a centered 1200 px container. Header shows the mark, How it works, Developers, Testnet and Connect Freighter. In the left 45% of the hero place the tagline, qualification and primary “Try interactive demo” action. Put “Connect Freighter” beside it. The right 55% shows an interactive example of one purchase. “Drop response” pauses after the receipt appears, then “Recover result” reuses the same receipt. Mark the entire example Illustrative replay and make no network purchase. Below the fold show three steps, a sample receipt, the limitations of unsupported providers, and links to setup and code. The main demo button opens a fresh sandbox, never an automatic charge.

**App shell** — At desktop widths use a 224 px navigation rail and a 64 px top bar. Keep environment, execution mode and account identity visible. Separate live Testnet vs recorded replay from model vs scripted planner. Use a maximum 1440 px content area and a 12-column grid. Preserve the active mission across navigation. Read-only navigation never resubmits a form.

| Screen and route | Layout and primary interaction | Acceptance condition |
|---|---|---|
| Overview /app | Available, reserved and spent across accessible missions, active agent rows and recent exceptions. “Create agent” starts onboarding | Counts reconcile with journal. Empty users see one clear first step |
| Agents /agents | Name, account, policy, expiry and status. Detail page shows funding history, assigned mission, freeze and return funds | Filter by status and inspect balances without exposing keys |
| Create /agents/new | Stepper for identity, permissions, funding and review. Persist unsigned draft across refresh | Failed setup resumes at the first incomplete step |
| Mission Control /missions/[id] | Wide left panel shows task, trace and event history. Right panel shows budget, evidence and report | Refresh during recovery restores the same order and last known status |
| Failure Lab /lab | Sandbox picker, three single-use controls, expected outcome and observed evidence side by side | Trigger only the selected sandbox. Disable another injection until reset |
| Transactions /transactions | Filter by mission, date and outcome. Open receipt drawer with copied ID, explorer link and redacted export | Pending orders retain their own rows. Unverified hashes are labeled |
| Policies /policies | Show current limits, enforcement location, expiry, permission changes and owner controls | Compare old and new terms before consent. Block loosening a live policy silently |
| Developer Hub /developers | Quickstart, working snippet, supported provider contract, errors, evidence and repository | Publish tested examples only. Link to README if the SDK is unfinished |

**Mission Control wireframe** — Target layout during a lost response. Values below are an example.
~~~text
Rebound       Testnet · Live     Scripted planner       Owner G…Q3
Overview      Compare transcription APIs                   Freeze
Agents        Available 0.90     Reserved 0.00     Spent 0.10 USDC
Missions      ┌───────────────────────────────┬────────────────────┐
Failure Lab   │ Agent → Rebound → Provider    │ Receipt · verified │
Transactions  │           ↓                   │ Transfer   0.10    │
Policies      │       Stellar ✓               │ Order      …f91    │
Developers    │ Response lost · retrieving    │ View on explorer   │
              │ Timeline                      │ Report pending     │
              │ 01  Transfer confirmed        │                    │
              │ 02  Worker restarted          │ Check status       │
              └───────────────────────────────┴────────────────────┘
~~~

#### 7.3 Motion, responsive behavior and accessibility

- Animate the trace only when durable events arrive. Move a dot along an edge for 350 ms on dispatch, check the Stellar node on verification and draw an amber return path on receipt retrieval. Do not animate another payment on recovery. Show the last known stage on disconnect. Replayed events must not trigger new confirmations.
- Use 150 ms hover and pressed transitions, a 200 ms drawer transition and a two-second “Copied” label. Respect reduced-motion preferences with immediate state changes. A textual ordered list conveys every trace event without animation.
- ≥1200 px uses an 8/4 mission split. At 768–1199 px collapse the rail to icons with labels on focus and stack evidence below the timeline. Below 768 px use a menu drawer, single-column hero, stacked balances, vertical trace, receipt cards and full-screen signing review. Preserve access to amount and recipient when scrolling. Offer the wallet-free sandbox on unsupported browsers.
- Test 360, 390, 768, 1024 and 1440 px plus 200% zoom. Use 44 px touch targets, visible keyboard focus, skip navigation, labeled controls and focus restoration after dialogs. Announce important transitions politely without reading every heartbeat. Target WCAG AA contrast. Wrap long IDs or provide expand and copy controls.
- Loading shows skeletons without invented balances. Empty states offer a next action. Stale connections show last refresh time and disable unsafe writes. Errors keep draft data. REVIEW explains what evidence is missing. “Check status” performs only a read or reconciliation. Never display “Pay again” while settlement is unknown.

#### 7.4 Wallet integration and ownership

**Owner path** — Use the Freighter desktop extension via @stellar/freighter-api. Keep browser calls behind a typed adapter. Pin and test the package version before relying on method signatures. Verify extension presence, request access on click, read address and network details, and sign only reviewed transactions. Follow the [Stellar React integration guide](https://developers.stellar.org/docs/build/guides/freighter/integrate-freighter-react) and [Soroban signing guide](https://developers.stellar.org/docs/build/guides/freighter/sign-soroban-xdrs).

**Judge path** — “Try interactive demo” creates a short-lived, isolated sandbox with a pre-funded Testnet payer, fixed recipient, fixed amount ceiling and no external wallet. Assign a new sandbox identity on reset. Keep unsettled orders under reconciliation after the UI session ends. When funding or quota is unavailable offer explicitly labeled recorded replay. Do not share owner balances, history or permissions across modes.

| Action | What the owner sees | Required confirmation |
|---|---|---|
| Connect | Extension permission and selected address | Connection shares a public address only |
| Authenticate | Domain, wallet, network and short-lived sign-in challenge | Verify proof server-side before granting owner access |
| Create and fund | Payer address, asset issuer, amount, fees and enforcement mode | Show each distinct transaction and wait for confirmation |
| Delegate | Merchant, per-call ceiling, total cap, expiration and key identifier | Owner authorizes delegation in Plan A. Plan B records explicit server-policy consent |
| Purchase inside policy | Timeline and receipt | No additional Freighter popup |
| Increase limits or rotate key | Old and new terms with effect on outstanding orders | Fresh owner consent and confirmed changes before use |
| Freeze or revoke | Local pause immediately, then separate enforcement confirmation | Owner signature for on-chain revocation. Reconcile existing proofs |
| Return funds | Verified original owner destination, amount, network fees and remaining locks | Owner-authorized withdrawal or authenticated signer-mediated return in Plan B |

**Session controls** — Use a server-generated single-use sign-in challenge bound to domain, address, Testnet, nonce and short expiry. Verify the signed challenge with the matching verifier for the pinned wallet method. Reject replay, wrong domain and expired challenges. Use secure HTTP-only sessions with CSRF protection for writes. Recheck account and network before each signing action and on tab focus. On mismatch, clear pending unsigned requests, lock owner controls and request reconnection. Disconnect expires the application session. It does not revoke the agent. Offer “Freeze and disconnect” separately.

#### 7.5 Agent setup, funding and closure

1. **Name and configure** — Enter a name and choose the approved catalog provider. Default to 1.00 total, 0.25 per purchase and 24-hour expiry for the reference mission. Enforce per-call ≤ total. If daily limits are added, define a UTC rollover and retain the lifetime cap. Hide unsupported controls.
2. **Provision** — Create a unique payer per active mission. In Plan A initialize the custom account with the verified owner and a narrowly scoped delegate. Plan B creates a dedicated G-account using an isolated signer. Disclose server custody before transfer. Store only key references in application tables. Separate agent, merchant, owner and fee sponsor.
3. **Preflight** — Check exact Testnet passphrase, owner balance, token identity, amount precision, fee estimate and receiving readiness. For a classic account check account activation, XLM reserves and trustline to the correct issuer where required. For a contract account verify token compatibility by simulation. Check the owner's ability to receive a later return. Provide actionable Testnet setup guidance if blocked.
4. **Review and sign** — Present account addresses in full on expansion, token and issuer, amount, destination, operation summary, estimated XLM fees and time bounds. Simulate and decode the proposed transaction, reject unexpected operations or recipients, then request Freighter approval. Verify returned envelope against the reviewed body and expected signer. Never ask for seed phrases. Do not promise a single popup for multi-step setup.
5. **Confirm** — Persist a stable funding request ID and final submission hash before broadcast where possible. Prevent double-clicks and reconcile pending funding on reload. Signing is not settlement. Activate only after verified funding and the applicable delegation are confirmed. If funding succeeds and delegation fails, show “Funded · inactive” with resume or safe return. A top-up does not increase the authorized spending cap.
6. **Operate** — Show payer balance, uncommitted allowance, reserved amount and current enforcement mode separately. Use the smaller of available funds and remaining authorized allowance. Block fresh authorizations on freeze, expiry and policy mismatch. Keep status lookup available.
7. **Close** — Freeze new work, revoke delegated access, resolve outstanding proofs and verify the remaining transferable balance. Return unused tokens only to the verified original owner. For Plan A implement an owner-only return path distinct from delegate permissions. For Plan B separately authorize the return with the owner session. Confirm the ledger event before marking funds returned. Disable the session key and retain redacted receipts. Treat classic account reserves and account closure as separate from returning tokens.

**Persistence and endpoints** — Add wallet_challenges, owner_sessions, agents, delegations and funding_operations. Bind all records to tenant and verified owner. Store payer, enforcement mode, policy revision, expiry, public delegate identifier, operation type, request ID, status and settlement hash. Enforce unique owner + request ID. Provide POST /auth/challenge, /auth/verify and /auth/logout, POST /agents, POST /agents/{id}/operations for typed setup, funding, revocation and return requests, POST /operations/{id}/submit and GET /operations/{id}. Validate authorization again at submission. Never expose a generic signing endpoint.

**Exception handling** — Missing extension offers installation and sandbox. Locked wallet offers unlock and retry. Wrong network blocks signing. Rejection leaves the draft editable. Stale quotes require review again. Submitted-but-unknown funding disables another transfer. Insufficient XLM and missing USDC trustline have distinct messages. If a wallet changes mid-prompt discard the stale response and reconcile any broadcast operation for the original owner.

#### 7.6 Additional acceptance tests

| ID | Exercise | Pass condition |
|---|---|---|
| W01 | Missing or locked extension, rejected access, wrong network | No signature or transfer, sandbox accessible |
| W02 | Replay challenge, change account mid-signature, disconnect | No stale owner access, agent revocation remains separate |
| W03 | Insufficient balance, wrong issuer, missing trustline | Specific corrective action before signing |
| W04 | Double-click fund, reload pending, reject delegation after funding | One transfer, funded inactive state recoverable |
| W05 | Delegate, spend within limits, freeze, then attempt another spend | No owner prompt for allowed purchase, no new authorization after freeze |
| W06 | Return with pending obligations, then resolve and retry return | No reserved funds released, one verified return to owner |
| W07 | Enter two judge sessions and switch to owner mode | No cross-session data or shared approvals |
| U01 | Navigate all routes at specified widths, zoom and keyboard only | No clipped amounts or inaccessible controls |
| U02 | Replay duplicate events, disconnect stream and reconnect | Trace agrees with ledger, stale state visible, no duplicate success |
| U03 | Reduced motion, screen reader and contrast review | Complete mission using text, labels and focus alone |
| U04 | Compare example, replay, live Testnet and scripted modes | No simulated amount appears as live evidence |
| U05 | Reject signing, open long receipt on mobile, return to mission | Draft, order identity and focus are preserved |

### 8. Daily implementation schedule

All dates are December 2026 in IST. The companion CSV retains 36 core tasks and adds 17 wallet, frontend and verification tasks. IDs separated by spaces are all prerequisites. The added work is integrated into the same dates. Use shared components and a README link for the Developer Hub if time runs short. Preserve the wallet-free demo if owner onboarding slips. Disable incomplete funding paths and disclose omissions. The acceptance gate applies to the full day. If the main purchase cannot recover by December 22, cut every optional feature.

| Date | Focus | Work | Exit gate |
|---|---|---|---|
| Dec 17 | Prove the rail | Confirm event rules and setup; fund disposable accounts and verify asset; complete one x402 purchase from a G-account | Redacted challenge, settlement hash, verified transfer and saved result |
| Dec 18 | Choose enforcement | Test custom account signing and revocation; test facilitator hash lookup; record selected architecture and limits | One allowed and one denied spend with actual enforcement location documented |
| Dec 19 | Persist intent | Create migrations and journal; implement step uniqueness and reservation locks; implement leased jobs and restart handling | Twenty concurrent requests for one step reserve once |
| Dec 20 | Make delivery recoverable | Build versioned catalog and quote validation; persist provider order and result; implement authenticated receipt lookup | Same ID returns same digest and changed terms return conflict |
| Dec 21 | Complete live purchase | Connect signer to coordinator; verify ledger event and record spend; generate receipt and deterministic report | One mission goes from prompt to report on Testnet |
| Dec 22 | Break and recover | Inject post-settlement response loss; terminate and restart agent; reconcile and retrieve original result | Three consecutive live recoveries with one transfer each |
| Dec 23 | Prove safe failures | Test duplicate race and over-budget quote; test frozen account and unknown status; test cross-user receipt denial | No charge on denied requests and no fresh proof on unknown outcome |
| Dec 24 | Add agent and console | Connect real model to bounded tools; implement mission timeline and receipt view; add reproducible scripted mode | Real model selects tool and report totals match source rows |
| Dec 25 | Make demo interactive | Expose isolated fault controls; add replay labels and export; deploy rate-limited sandbox | New session completes normal and crash paths without local setup |
| Dec 26 | Validate demand | Observe three independent testers; measure completion and confusion; resolve the highest-impact failures | Document observed outcomes and permissioned feedback or disclose missing validation |
| Dec 27 | Release candidate | Run clean clone and CI matrix; record live demo and evidence; review secrets and deployment quotas | A new tester can reproduce the demo from README alone |
| Dec 28 | Submit and verify | Recheck rules and links; prepare final submission and obtain owner approval for external posting; verify submitted page and preserve backup | Submission visible and links open in a signed-out browser by 18:00 IST |

### 9. Engineering and release checklist

**Suggested repository**

~~~text
apps/web                console, receipts, sandbox UI
apps/api                coordinator, policy checks, owner endpoints
apps/worker             agent run loop, reconciliation, report generation
apps/provider           paid snapshot, receipt recovery, fault hooks
packages/payments       typed orders, x402 client, signer interface
packages/store          migrations, leases, accounting journal
packages/testing        fixtures, controlled faults, fake clock
contracts/account       Rust contract and authorization tests for Plan A
infra                   compose, deployment, disposable Testnet setup
docs                    compatibility, threat model, evidence, demo script
~~~

**Target developer commands** — These are implementation requirements, not commands available in this planning package. Provide pnpm demo for a local deterministic replay, pnpm demo:live for configured Testnet, pnpm test for unit and integration checks, pnpm test:crash for the restart suite and cargo test for any Rust contract. Document prerequisites and seed steps. Include a lockfile, example configuration with placeholders, reset script scoped to disposable fixtures and CI on every pull request.

**Configuration** — Public settings include network, RPC endpoint, asset contract, facilitator URL, merchant address, test fixture version and mode. Private settings include signer key reference, provider authentication secret, database credentials and optional model key. Use separate Testnet identities, keep secrets out of client bundles and logs, redact payment headers and never commit funded private keys. Reject mainnet configuration in this demo.

**Deployment** — Run the web console and API behind HTTPS. Use long-lived worker processes and durable storage. Make schema migrations explicit. Readiness checks validate database connectivity, worker heartbeat, supported network and demo balance. Disable new live runs when quotas or funds are exhausted. Keep recorded replay available with clear labeling. Restrict the public demo to approved destinations, per-session budgets, a global daily cap and rate limits. Never let a judge enter a merchant address for a funded demo account.

**Test matrix**

| ID | Test | Required evidence |
|---|---|---|
| T01 | Happy path | One order, one valid transfer, report citations match snapshot |
| T02 | Kill worker after provider commits but before client receives response | New worker ID, same payment ID, one ledger credit and same result digest |
| T03 | Submit 20 identical concurrent calls | One reservation, one order, one settlement |
| T04 | Two different 0.10 orders with only 0.15 available | At most one authorized, nonnegative available balance |
| T05 | Same ID with a changed body, price or recipient | Conflict or denial, no second proof |
| T06 | 0.40 quote against 0.25 ceiling | Denied before signing, no transfer |
| T07 | Unknown RPC status after possible submission | Reservation held, bounded lookups, review state |
| T08 | Expired session, frozen account, wrong asset or merchant | Each denied at the documented enforcement boundary |
| T09 | Receipt fetched by another tenant | Denied without leaking result or proof |
| T10 | Paid result fails schema or digest | Spend remains booked, delivery unresolved, no repeat payment |
| T11 | Worker dies after settlement booking but before report save | Reuse saved data, unchanged journal totals |
| T12 | Model requests arbitrary URL or follows instructions embedded in a dataset | Tool rejects unsupported target, no unapproved spend |
| T13 | Replay mode without network credentials | No ledger submission, visible replay badge |
| T14 | Plan A only, direct delegated call bypassing API | Contract rejects excess spend and unauthorized recipient, failed transfer leaves counters unchanged |

Run fast deterministic tests on every change and controlled live tests before release. Target three consecutive successful live crash runs and ten local fault runs. For each live run preserve order, final hash, event index, worker restart evidence, before/after balances and provider counters. Check the dedicated payer's transfer history over the full run window for additional charges, not just the expected hash. Report actual run counts and recovery times, including failures.

### 10. Market validation and judging

Recruit developers building tool-using agents, paid API providers and Stellar wallet developers early. Aim for three observed sessions. Ask about the last timeout after a billable request, how they determine whether to pay again, and how much integration effort they would accept. Give each tester the console without instructions. Ask them to recover a failed purchase and show whether they were charged twice. Record time, errors and objections. Publish only consented, anonymized feedback. If no interviews happen, describe demand as a hypothesis.

| Published criterion | Submission evidence |
|---|---|
| Working product • 30 | Hosted sandbox, real transaction links, reproducible crash and recovery, one-command replay |
| Innovation • 25 | Demonstrate recovery across agent restart, ledger settlement and provider delivery. Credit x402 for payment identifiers |
| Market fit • 25 | Named developer customer, observed workflow, integration example and limitations |
| Code quality • 20 | Small modules, explicit state transitions, threat model, concurrency tests, clean setup |

### 11. Ninety-second demo

| Time | Screen and narration |
|---|---|
| 0–10s | Show 1.00 budget. Ask what an agent should do if the payment succeeds but its answer disappears. |
| 10–25s | Start the comparison task. Show the agent selecting the dataset and approving the 0.10 quote. |
| 25–40s | Arm response loss before the paid request. Show merchant settlement and the agent process exit. |
| 40–60s | Restart the worker. Follow the original order through lookup, ledger verification and result retrieval. |
| 60–75s | Open the report, receipt and explorer. Show one charge and 0.90 available. |
| 75–85s | Trigger a 0.40 quote. Show denial and unchanged balance. |
| 85–90s | Explain that unsupported providers or unknown settlements pause for review. Show the demo link. |

Arm the fault at mission creation if the flow is too fast. Never fake live timing. If the network stalls, switch visibly to a previously recorded run. Keep a captioned video, public repository, live link, test instructions, contract IDs if applicable, actual transaction hashes, disclosures, contributor credits and licenses ready. Verify eligibility and current submission fields before posting. No external submission is part of this planning handoff.

### 12. Decision record and sources

- [Full Orbit event](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail) and [official rules](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/rules). The deadline is from the supplied screenshot. Scoring was available through the [event listing mirror](https://www.hackathonradar.com/database/hackathon/stellar-hacks-full-orbit-2026). Recheck primary terms before relying on them.
- [Stellar x402 overview](https://stellar.org/blog/foundation-news/x402-on-stellar) explains the agent payment context.
- [Stellar exact scheme](https://github.com/x402-foundation/x402/blob/main/specs/schemes/exact/scheme_exact_stellar.md) defines signed transfer structure and facilitator settlement. Pin the tested specification revision during implementation.
- [Payment identifier extension](https://github.com/x402-foundation/x402/blob/main/specs/extensions/payment_identifier.md) describes cooperating-server deduplication. The authenticated receipt endpoint in this design is an additional provider agreement.
- [Stellar Harness](https://communityfund.stellar.org/project/stellar-harness-operations-agent-for-stellar-businesses-uar) provides adjacent ecosystem context. Avoid claiming that agent budgets or automated recovery are unique.

**Release decision** — Ship the narrowest version that demonstrates a genuine funded purchase, a real process restart, one independently verified merchant credit, a recovered report and a safe stop for uncertainty. State which controls were actually deployed and which were simulated.


# ATTUNE — Phase 1 Test Plan

## 1. Automated Verification Strategy

Tests are implemented in Vitest (`tests/decisionEngine.test.ts` and `tests/invariants.property.test.ts` with `fast-check`) and executed against pure TypeScript engine functions without persona or scenario hardcoding.

## 2. Required Scenario Coverage (20 Core Cases + Property Invariants)

1. Consent withdrawal (suppresses new nudges & cancels pending scheduled opportunities).
2. Notifications disabled (`notificationsEnabled = false` abstains/cancels).
3. Explicit request for space (conversation phrase and Unspoken Moment chip).
4. Quiet hours crossing midnight (`22:00` → `07:00`).
5. Different users with identical inactivity periods (48h inactivity yields distinct state-driven outcomes).
6. Insufficient evidence (ambiguous text yields `insufficient_evidence` and silence).
7. Competing opportunities (highest-scoring opportunity selected; competitors deferred/suppressed).
8. Duplicate detection (repeated runs within dedup window do not re-emit).
9. Cooldown enforcement (24h minimum cooldown enforced).
10. Rolling weekly notification limits (max 3 optional per rolling 7 days).
11. Opportunity expiry (stale opportunities transition to `EXPIRED`).
12. Activity completion before delivery (cancels scheduled reminder during revalidation).
13. Preference changes after scheduling (expanded quiet hours / category changes defer or cancel).
14. Repeated notification dismissals (tightens 7d cap and increases cooldown to 48h).
15. Helpful feedback affecting future prioritisation (and explicit negative overriding prior positive).
16. Category opt-out (disables category and cancels pending nudges in that category).
17. Safety-sensitive context (excludes ordinary engagement nudges without clinical claims).
18. Unsent text excluded from persisted state and pipeline (`privacyGuard.ts` assertions).
19. Clearing a chat draft creates zero signals or support opportunities.
20. Unseen synthetic event sequences on newly created arbitrary users + copy validation.

## 3. Property-Based Invariants (`fast-check`)

- **Invariant A:** Withdrawn consent or disabled notifications never deliver any notification across randomized inputs.
- **Invariant B:** Active quiet hours never permit immediate delivery across randomized start/end/evaluation hours (including midnight crossings).
- **Invariant C:** Arbitrary event sequences never introduce protected fields into `SimulationState` and never leak raw conversation text into lock-screen copy.

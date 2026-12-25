# Change the plan: "Adjust" and places from Discover (PRO)

Two ways to change a saved trip plan without starting over. Both need PRO on the trip: the **organizer's** subscription or a purchase for this trip (never the caller's PRO); friends use them for free on such a trip. Plan and decisions: `prompts/plan-offline/plan.md`, parts 2 and 3 (D4–D8, D12–D16, D20–D27). Server details: `adjust-plan` and `plan_change_requests` in [backend.md](../../backend.md).

## Adjust a place, a part of the day or a day
Entry: "Dostosuj" on an AI card and at a part of the day, both `AdjustEntry`; "Dostosuj dzień" is a row of `DayActions` under the day header, grouped with "Przebuduj resztę dnia" (D31). Hidden offline and on cards without a name.

1. `AdjustPlanSheet`: one reason from a fixed list (`PlanAdjustReasonSchema`; no free text, because it would reach the prompt).
2. `usePlanAdjust(tripId).propose` → `adjust-plan` `propose` → a **draft** and a preview (`proposalParts`). 3 per user per day (`PLAN_ADJUSTS_PER_DAY`).
3. The organizer accepts their own draft at once ("Zamień" / "Usuń z planu"). A friend sends it ("Wyślij do organizatora") and it becomes **pending**.
4. The organizer decides in `ChangeRequestsSheet` ("Propozycje znajomych (n)"). Accepting saves the plan and marks the request in one transaction. Rejecting is free and needs no PRO (D22).
5. A request whose place or part of the day has changed meanwhile becomes **expired**, not rejected.

## Add a place from Discover
1. Organizer: "Dodaj do planu" on a card in the Plan tab's Discover (`PlaceAction`). The pick lives in memory per trip in `PlanScreen` and is gone after an app restart.
2. Friend: "Zaproponuj do planu" → `propose` with `target.kind = 'place'` → pending at once: no AI, no Google call, no quota, also on a trip without a plan. At most 10 pending per friend.
3. The organizer accepts it in `ChangeRequestsSheet`; the plan does not change yet, the place waits. "Waiting" always comes from `waitingPlaces()` (`src/lib/plan-waiting-places.ts`), never from the status alone. At most 10 waiting.
4. `RecalculateBar` ("Przelicz plan (n)", Plan and Discover, organizer only) opens a sheet with all selected places (`selectedPlaces.ts`). Without PRO it is a secondary button with the PRO badge that opens `TripProSheet` ([subscription.md](subscription.md)). At most 10 go into one run (`MAX_REQUIRED_PLACES`), the oldest first. Taking a friend's place off the list rejects the proposal after a confirmation (D25).
5. Submit → `generate-trip-plan` with the plan's saved `settings` and `requiredPlaceIds`. A plan without `settings` (saved before this feature) or no plan → the wizard first (D15).
6. Success replaces the plan. Accepted changes and places added earlier stay. Any failure keeps the old plan and the selection. A friend's accepted place that later leaves the plan ("Ułóż od zera", a day replan) waits again; the organizer's own picks do not come back.

A place added by a person is a solid organizer stop (`AddedStopCard`), not an AI card: no AI badge, reason or match line, and "Dodane przez: …" (D26: "Znajomy" for someone who left the trip).

"Ułóż od zera" ("Start over", D27) is different: it generates from the wizard and drops added places; its dialog says so.

**Needs internet:** yes. Offline "Dostosuj" is hidden, adding and recalculating are disabled with an explanation; "Dodane przez" stays readable.

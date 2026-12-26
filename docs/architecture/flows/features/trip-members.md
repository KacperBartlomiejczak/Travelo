# People of an existing trip

Entry: "Edit" in the travellers card on the home screen, or "People on the trip" in the ⋮ menu; organizer only. Route `/trips/[tripId]/friends` → `TripFriendsScreen` (`src/features/trip-friends/`), on the current trip from `useCurrentTrip`. Plan: `prompts/friends-edit/plan.md`.

- **Saving:** every change is saved at once, per person, with `useAddTripMember` / `useUpdateTripMember` / `useRemoveTripMember` (`src/hooks/useTripMembers.ts`: never retried, the trip is re-read after success and after an error). `useMemberSaves` runs the changes of one card one after another, keeps the card busy and turns each result into a snackbar or a full-screen error.
  - Name: saved when the field is left, if it changed and is valid. Interests: saved when the sheet closes, if they changed and are not empty.
  - A friend with an account is read-only and can only be removed.
- **Add** (`TripRepository.addMember`): one new card at a time; `AddTripMemberInputSchema` → `rpc('add_trip_member')`. The member id is made once per card, so a retry after a lost answer adds nobody twice; if the re-read shows the id in the trip, the new card goes away. The daily amount is the organizer's, including a budget change still on the phone. At most `MAX_COMPANIONS` (19) friends.
- **Remove** (`removeMember`), after a confirm dialog: the phone first sends its waiting expenses; if one of that person is still unsent → `UnsentExpensesError`. Then `rpc('remove_trip_member')`; `FI005` / `23503` → `MemberHasExpensesError` (with the count when known; "Show expenses" opens `/expenses`). Afterwards the person is dropped from a budget change still waiting on the phone, because `set_trip_budget` refuses a change that names someone outside the trip.
- **Update** (`updateMember`): updates `display_name` / `interests` where `user_id is null`; no row → `MemberNotEditableError`.
- **Errors:** `failure.ts` maps the error class to the text and buttons; a retry is offered only for a lost connection and unknown errors. An error waits until every other modal of the screen is gone (iOS shows one at a time).
- **Leaving:** a typed but uncommitted name is saved first and running saves are awaited; if one fails, the screen stays and shows the error. An unsaved new card asks first.
- **Offline:** the list stays visible and every action is disabled. If the connection drops during an edit, the save is still tried and ends in the "no connection" error, so nothing is lost silently.
- **AI plan:** not rebuilt; when a plan exists, the snackbar says it will be used the next time a plan is generated.

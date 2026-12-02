# OctoFit Tracker architecture

OctoFit Tracker is a three-tier application for a school fitness program. The starter code includes API contracts and intentionally incomplete implementation points so you can use GitHub Copilot agent mode in a test-driven loop.

![Three-tier OctoFit architecture](../.github/images/octofit-architecture.svg)

## Tier boundaries

- **Presentation tier**: React 19, Vite, React Router, Bootstrap, and a shared API client in `octofit-tracker/frontend/src`.
- **Logic tier**: Express and TypeScript routes/services in `octofit-tracker/backend/src` expose `/api/*` behavior on port `8000`.
- **Data tier**: Mongoose models and seed data in `octofit-tracker/backend/src/models` and `src/scripts/seed.ts` persist to MongoDB on port `27017`.

## Ports and environment rules

- MongoDB: `27017`
- Express API: `8000`
- Vite frontend: `5173`
- The browser calls relative `/api` paths. Vite proxies them to `http://localhost:8000`, so the unauthenticated API port stays private in Codespaces. `VITE_API_BASE_URL` can override the base URL.

## API contract

| Capability | Method and path | Expected behavior |
| --- | --- | --- |
| Activity tracking | `GET /api/activities`, `POST /api/activities` | List and create valid activity records. POST accepts `userId`, `teamId`, `type`, and `minutes`; `userId` and `teamId` must be well-formed IDs for an existing user and team; otherwise respond with a deliberate 4xx (never a 500 from a cast error). A created activity stores the submitted `user`, `team`, `type`, and `minutes` plus computed `points` and `occurredAt`. |
| Teams | `GET /api/teams`, `POST /api/teams` | List and create teams with members. Created and listed teams keep the submitted `name` and `mascot`. Reject a team without a name with `400`. |
| Leaderboard | `GET /api/leaderboard` | Return teams ordered by the sum of their activity points, highest first. Each entry has `teamName`, `totalPoints`, and a 1-based `rank`. |
| Workout suggestions | `GET /api/workouts/suggestions/:userEmail` | Recommend workouts from recent activity patterns for the matching seeded user's email address. The first suggestion's `focus` matches that user's goal or recent activity, with a `reason` explaining why. An email with no matching user returns a deliberate 4xx (for example, `404`). |

## Implementation decisions

- Presentation tier decision: Keep route components responsible for rendering only. Use the shared API client with relative `/api` paths, and expose accessible loading, empty, and error states for each capability.
- Logic tier decision: Keep request validation and business rules in backend services; routes return the documented response envelopes and pass errors to the existing Express error handler. Invalid input and unknown users receive deliberate 4xx responses, not cast-error 500s.
- Data tier decision: Use Mongoose models to enforce required fields, types, and defaults. Seed stable demo records with upserts so seeding is repeatable and does not remove unrelated application data.
- Activity tracking approach: Validate `userId`, `teamId`, activity type, and positive minutes before writing. Confirm both referenced records exist, then persist their IDs, the submitted activity details, computed points, and an occurrence timestamp.
- Team management approach: List and create teams through the service layer. Require a name, retain the submitted name and mascot, and default omitted members to an empty array.
- Leaderboard approach: Sum activity points by team, sort totals descending, and return each team name, total, and 1-based rank.
- Workout suggestions approach: Find the user by email, consider their goal and recent activities when selecting the first suggestion, and include a reason. Return a deliberate 4xx response if no user matches.

## Test plan

- Run `npm run test:data --prefix octofit-tracker/backend` to check model validation and non-destructive, idempotent seeding. A failure indicates a schema/default or seed-data contract is incomplete. Most recent run: 4 failed, 1 passed; failures reported missing required model validation.
- Run `npm run test:api --prefix octofit-tracker/backend` to check request validation, persistence, response shapes, leaderboard ordering, and user-specific suggestions. A failure indicates the affected endpoint or its service behavior does not meet the API contract. Most recent run: 4 failed; invalid writes returned `501`, the leaderboard was empty, and the first suggestion did not match the user's activity pattern.
- Run `npm test --prefix octofit-tracker/frontend` to check API-backed rendering and accessible loading, empty, and error states across routes. A failure indicates the presentation behavior or API integration is incomplete. Most recent run: 15 failed.
- Run `npm run build --prefix octofit-tracker/backend` to type-check the backend. A failure indicates a TypeScript or backend build error. Not run in the most recent validation.
- Run `npm run build --prefix octofit-tracker/frontend` to type-check and build the frontend. A failure indicates a TypeScript or frontend build error. Not run in the most recent validation.

Implementation order: complete the data contract and seed first, then backend endpoint behavior, then frontend integration; run the corresponding focused tests at each step and both builds after implementation.

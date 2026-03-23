# Diet Planner

Weekly diet planner with condition-aware recommendations, CSV dataset integration, and account-based saved plans.

## Run

1. Install dependencies:
   - `npm install`
2. Start app:
   - `npm start`
3. Open:
   - `http://localhost:3000`

## Backend API

- `GET /api/health`
- `POST /api/users/ensure`
- `POST /api/plans/save`
- `GET /api/plans/latest/:username`
- `GET /api/plans/history/:username?limit=12`
- `GET /api/plans/by-id/:username/:planId`
- `DELETE /api/plans/latest/:username`

## Storage

- SQLite database file: `data/dietplanner.db`
- Local browser fallback is still available when backend is unreachable.

LINK- https://nutriai-rgxm.onrender.com/

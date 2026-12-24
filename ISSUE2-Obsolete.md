# Issue 2: "Failed to update project" and potential API endpoint inconsistencies

## Date: 2026-04-28

## Context

This issue follows the fix for "Failed to create step" (see commit b46821d and 06886c8). After fixing step creation, the user reports "Failed to update project" and suspects there may be similar issues across all save operations.

## Assessment Results

### API Endpoint Mapping Audit

| Operation | Frontend API Call | Backend Route | Status |
|-----------|------------------|---------------|--------|
| `fetchProjects` | `GET /projects` | `router.get('/')` in projects.ts | OK |
| `createProject` | `POST /projects` | `router.post('/')` in projects.ts | OK |
| `updateProject` | `PUT /projects/:id` | `router.put('/:id')` in projects.ts | OK |
| `deleteProject` | `DELETE /projects/:id` | `router.delete('/:id')` in projects.ts | OK |
| `createStep` | `POST /projects/:projectId/steps` | `router.post('/:projectId/steps')` in projects.ts | FIXED |
| `updateStep` (nested) | `PUT /projects/:projectId/steps/:stepId` | `router.put('/:projectId/steps/:stepId')` in projects.ts | OK |
| `deleteStep` (nested) | `DELETE /projects/:projectId/steps/:stepId` | `router.delete('/:projectId/steps/:stepId')` in projects.ts | OK |
| `updateStepApi` | `PUT /steps/:stepId` | `router.put('/:id')` in steps.ts | OK |
| `deleteStepApi` | `DELETE /steps/:stepId` | `router.delete('/:id')` in steps.ts | OK |

### Live API Testing Results (2026-04-28)

All endpoints tested with valid JWT token against `https://api.khortech.com.au/api`:

- `POST /auth/login` - Returns valid accessToken and refreshToken
- `GET /projects` - Returns projects array
- `PUT /projects/:id` - Returns updated project (tested with title update)
- `DELETE /projects/:id` - Returns HTTP 204
- `POST /projects/:projectId/steps` - Returns created step (FIXED)
- `PUT /projects/:projectId/steps/:stepId` - Returns updated step
- `PUT /steps/:stepId` - Returns updated step
- `DELETE /steps/:stepId` - Returns HTTP 204

**All backend endpoints are responding correctly with proper authentication.**

## Potential Root Causes for "Failed to update project"

Since the backend endpoints are working correctly when tested directly, the issue may be in the frontend:

### 1. Token Not Being Sent

The `fetchWithAuth` function in `frontend/src/api.ts` only adds the Authorization header if `getAccessToken()` returns a truthy value. If the token is not in localStorage or has expired without proper refresh, the request will be sent without auth and return 401.

```typescript
// frontend/src/api.ts lines 7-20
async function fetchWithAuth(input: string, init: RequestInit = {}): Promise<Response> {
  const token = getAccessToken()
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> || {}),
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }
  // ...
}
```

### 2. isAdmin State Not Synchronized

The store checks `get().isAdmin` before making API calls. If `isAdmin` is false, the API call is skipped entirely and changes are only saved to localStorage. There was a previous fix for this (commit b4f0fb8) but it may have regressed.

```typescript
// frontend/src/store/useProjectStore.ts lines 122-126
if (get().isAdmin) {
  updateProjectApi(id, updates).catch((err: any) => {
    set({ error: err.message || 'Failed to update project' })
  })
}
```

### 3. Token Expired / Refresh Failure

The token refresh logic in `fetchWithAuth` (lines 22-38) has a potential issue: if the refresh fails, it returns the original 401 response without throwing an error. The caller then gets `!res.ok` and throws "Failed to update project".

### 4. CORS / Network Issues

The backend has Express CORS disabled (commented out in server.ts lines 22-28) with the assumption that Caddy handles it. If Caddy is misconfigured, preflight requests may fail.

## Files Involved

- `frontend/src/api.ts` - API client functions, fetchWithAuth
- `frontend/src/store/useProjectStore.ts` - Store actions that call API functions
- `frontend/src/hooks/useAuth.ts` or similar - Auth state management (not examined)
- `backend/src/server.ts` - CORS configuration
- `backend/src/middleware/auth.ts` - JWT verification

## Recommended Next Steps

1. **Check browser DevTools Network tab** - Look for the actual `updateProject` request. Is it sending the Authorization header? What is the response status?
2. **Verify isAdmin state** - Add console logging to confirm `isAdmin` is true when updateProject is called
3. **Test token refresh flow** - Let token expire and observe refresh behavior
4. **Check CORS headers** - Verify Caddy is adding proper CORS headers

## Related Commits

- b46821d: fix: add missing nested step routes under /projects/:projectId/steps
- 06886c8: fix: inject projectId from URL params into step create validation
- b4f0fb8: fix: sync isAdmin state from useAuth to project store

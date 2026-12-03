// REBUILD HARNESS — stub for `@/hooks/use-auth`.
//
// Returns the same surface as the real hook (isLoading, isAuthenticated,
// user, signIn, signOut). The user doc mirrors the fields pages consume.

export function useAuth() {
  return {
    isLoading: false,
    isAuthenticated: true,
    user: {
      _id: "user-1",
      name: "Abel Tesfaye",
      email: "abel@example.com",
      role: "user",
    },
    signIn: async (_provider?: string, _credentials?: unknown) => {},
    signOut: async () => {},
  };
}

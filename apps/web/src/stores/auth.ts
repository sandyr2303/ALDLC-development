import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { User, Organization } from '@/types/api'

interface AuthState {
  user: User | null
  org: Organization | null
  token: string | null
  isAuthenticated: boolean
  isLoading: boolean

  setUser: (user: User) => void
  setOrg: (org: Organization) => void
  setToken: (token: string) => void
  logout: () => void
  setLoading: (loading: boolean) => void

  hasPermission: (permission: 'admin' | 'engineer' | 'viewer') => boolean
  isAdmin: () => boolean
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      org: null,
      token: null,
      isAuthenticated: false,
      isLoading: true,

      setUser: (user) => set({ user, isAuthenticated: true }),
      setOrg: (org) => set({ org }),
      setToken: (token) => set({ token }),
      logout: () =>
        set({
          user: null,
          org: null,
          token: null,
          isAuthenticated: false,
        }),
      setLoading: (isLoading) => set({ isLoading }),

      hasPermission: (permission) => {
        const { user } = get()
        if (!user) return false
        const hierarchy = ['viewer', 'engineer', 'admin']
        return hierarchy.indexOf(user.role) >= hierarchy.indexOf(permission)
      },

      isAdmin: () => {
        const { user } = get()
        return user?.role === 'admin'
      },
    }),
    {
      name: 'aldlc-auth',
      partialize: (state) => ({
        token: state.token,
        user: state.user,
        org: state.org,
      }),
    },
  ),
)

// Seed with mock data for development
export function seedMockAuth() {
  const store = useAuthStore.getState()
  if (!store.user) {
    store.setUser({
      id: 'usr_01',
      email: 'admin@acme.corp',
      name: 'Alex Chen',
      role: 'admin',
      orgId: 'org_01',
    })
    store.setOrg({
      id: 'org_01',
      name: 'Acme Corp',
      slug: 'acme',
      plan: 'enterprise',
      creditBalance: 4820.5,
      seatCount: 12,
    })
    store.setToken('mock_token_dev')
    store.setLoading(false)
  }
}

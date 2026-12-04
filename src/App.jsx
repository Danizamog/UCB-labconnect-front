import AppRoutes from './app/routes/AppRoutes'
import { useAuthStore } from './features/auth/store/authStore'
import './assets/ui-refresh.css'

function App() {
  const { isAuthenticated, user, login, register, loginWithInstitutionalSSO, refreshSession, logout } = useAuthStore()

  return (
    <AppRoutes
      isAuthenticated={isAuthenticated}
      user={user}
      onLogin={login}
      onRegister={register}
      onInstitutionalLogin={loginWithInstitutionalSSO}
      onRefreshSession={refreshSession}
      onLogout={logout}
    />
  )
}

export default App

import { Route, Routes, useNavigate, Navigate } from 'react-router-dom'
import { useManager } from '../features/auth/hooks/useManager.js'
import { HandoverPage } from '../pages/HandoverPage.js'
import { LoginPage } from '../pages/LoginPage.js'

export function AppRoutes() {
  const { manager, reviewerEmail, setManager, signOut } = useManager()
  const navigate = useNavigate()
  return <Routes>
    <Route path="/" element={<HandoverPage manager={manager} signOut={signOut}/>}/>
    <Route path="/login" element={manager ? <Navigate to="/" replace/> : <LoginPage
      onLogin={account => { setManager(account); navigate('/', { replace: true }) }}
      reviewerEmail={reviewerEmail}
    />}/>
    <Route path="*" element={<Navigate to="/" replace/>}/>
  </Routes>
}

import { useState } from 'react'
import { GameLayout } from './GameLayout'
import { HomePage } from '../features/home/HomePage'
import { RoleConfirmationPage } from '../features/role-confirmation/RoleConfirmationPage'

type Screen = 'home' | 'role-confirmation'

export default function App() {
  const [screen, setScreen] = useState<Screen>('home')

  return (
    <GameLayout>
      {screen === 'home' ? (
        <HomePage onStart={() => setScreen('role-confirmation')} />
      ) : (
        <RoleConfirmationPage onBack={() => setScreen('home')} />
      )}
    </GameLayout>
  )
}

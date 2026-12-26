import type { ReactNode } from 'react'
import './GameLayout.css'

type GameLayoutProps = {
  children: ReactNode
}

export function GameLayout({ children }: GameLayoutProps) {
  return (
    <div className="game-layout">
      <header className="game-header">
        <div className="game-brand">
          <span className="game-brand-mark" aria-hidden="true">
            月
          </span>
          <span>人狼ゲーム</span>
        </div>
        <span className="game-status">
          <span className="game-status-indicator" aria-hidden="true" />
          Prototype
        </span>
      </header>

      <main className="game-main">{children}</main>

      <footer className="game-footer">
        <span>人狼ゲーム プロトタイプ</span>
        <span>人間1人とAI4人で遊ぶブラウザゲーム</span>
      </footer>
    </div>
  )
}
import './HomePage.css'

type HomePageProps = {
  onStart: () => void
}

const roles = [
  { name: '村人', count: '03', icon: '村' },
  { name: '人狼', count: '01', icon: '狼' },
  { name: '占い師', count: '01', icon: '占' },
]

export function HomePage({ onStart }: HomePageProps) {
  return (
    <div className="home-page">
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <p className="eyebrow">ONE HUMAN · FOUR AI</p>
          <h1 id="hero-title">
            静かな夜に、
            <br />
            推理をはじめよう。
          </h1>
          <p className="hero-description">
            人間1人とAI4人で遊ぶ、人狼ゲームのプロトタイプです。
            <br className="desktop-break" />
            会話と推理を重ね、村に潜む人狼を見つけましょう。
          </p>
          <button className="start-button" type="button" onClick={onStart}>
            ゲーム開始
          </button>
          <p className="availability-note">
            開始後は画面確認用の仮役職が表示されます。
          </p>
        </div>

        <aside className="setup-card" aria-label="ゲームの基本構成">
          <div className="card-heading">
            <div>
              <p className="card-kicker">GAME SETUP</p>
              <h2>村の構成</h2>
            </div>
            <span className="player-count">5人</span>
          </div>

          <ul className="role-list">
            {roles.map((role) => (
              <li className="role-row" key={role.name}>
                <span className="role-icon" aria-hidden="true">
                  {role.icon}
                </span>
                <span className="role-name">{role.name}</span>
                <span className="role-count">{role.count}</span>
              </li>
            ))}
          </ul>

          <div className="card-footer">
            <span>PLAYER</span>
            <span>人間 1&nbsp; / &nbsp;AI 4</span>
          </div>
        </aside>
      </section>
    </div>
  )
}

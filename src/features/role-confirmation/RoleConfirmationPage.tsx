import './RoleConfirmationPage.css'

type RoleConfirmationPageProps = {
  onBack: () => void
}

export function RoleConfirmationPage({
  onBack,
}: RoleConfirmationPageProps) {
  return (
    <section
      className="role-confirmation-page"
      aria-labelledby="role-confirmation-title"
    >
      <div className="role-confirmation-card">
        <p className="eyebrow">ROLE CONFIRMATION</p>
        <h1 id="role-confirmation-title">役職を確認</h1>
        <p className="role-introduction">
          ゲーム開始後、あなたに割り当てられた役職をここで確認します。
        </p>

        <div className="role-preview" aria-label="仮の役職">
          <span className="role-preview-label">画面確認用の仮データ</span>
          <strong>村人</strong>
        </div>

        <p className="role-disclaimer">
          実際の役職抽選やゲーム進行はまだ行っていません。
        </p>

        <div className="role-actions">
          <button className="role-next-button" type="button" disabled>
            次へ
          </button>
          <span className="role-next-note">次のゲーム画面は準備中です。</span>
          <button
            className="role-back-button"
            type="button"
            onClick={onBack}
          >
            タイトルへ戻る
          </button>
        </div>
      </div>
    </section>
  )
}
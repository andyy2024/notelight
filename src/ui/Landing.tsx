import { OpenFileButton } from './OpenFileButton.tsx'

interface Props {
  loading: boolean
  error?: string
  onOpenFile: (file: File) => void
}

export function Landing({ loading, error, onOpenFile }: Props) {
  return (
    <main className="grid min-h-0 flex-1 place-items-center p-8">
      {loading ? (
        <p className="text-muted">Opening the score…</p>
      ) : (
        <div className="max-w-md">
          <h1 className="text-3xl font-semibold tracking-tight">Notelight</h1>
          <p className="mt-3 leading-relaxed text-muted">
            Open a MusicXML score and play it on your piano. The score follows you and shows which
            notes were right.
          </p>
          {error ? (
            <p role="alert" className="mt-4 text-missed">
              {error}
            </p>
          ) : null}
          <div className="mt-6 flex items-center gap-4">
            <OpenFileButton className="bg-ink text-paper hover:bg-ink/85" onOpenFile={onOpenFile} />
            <span className="text-sm text-muted">or drop a .musicxml or .mxl file here</span>
          </div>
        </div>
      )}
    </main>
  )
}

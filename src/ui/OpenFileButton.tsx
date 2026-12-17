interface Props {
  className?: string
  onOpenFile: (file: File) => void
}

export function OpenFileButton({ className = '', onOpenFile }: Props) {
  return (
    <label
      className={`cursor-pointer rounded-md px-3 py-1.5 font-medium has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-next ${className}`}
    >
      Open score
      <input
        type="file"
        accept=".musicxml,.xml,.mxl"
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = '' // so the same file can be opened again
          if (file) onOpenFile(file)
        }}
      />
    </label>
  )
}

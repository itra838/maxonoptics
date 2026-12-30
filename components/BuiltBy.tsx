import Image from 'next/image'

/** "Built by Veebiaju". The store footer has the orange logo; the tools use `quiet`: small, in the footer's own text color, so red light holds too. */
export function BuiltBy({ quiet = false, className = '' }: { quiet?: boolean; className?: string }) {
  return (
    <a href="https://veebiaju.ee/" target="_blank" rel="noopener" className={`built-by inline-flex min-h-7 shrink-0 items-center underline-offset-4 hover:underline ${quiet ? 'gap-1.5' : 'gap-2'} ${className}`}>
      Built by
      {quiet
        ? <span role="img" aria-label="Veebiaju" className="inline-block aspect-[402/96] h-3.5 bg-current [mask:url(/brand/veebiaju.png)_center/contain_no-repeat]" />
        : <Image src="/brand/veebiaju.png" alt="Veebiaju" width={402} height={96} className="h-[22px] w-auto" />}
    </a>
  )
}

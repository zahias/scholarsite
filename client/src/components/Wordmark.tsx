export default function Wordmark({ inverse = false }: { inverse?: boolean }) {
  return <span className={`font-serif text-2xl tracking-tight whitespace-nowrap ${inverse ? "text-white" : "text-[#102841]"}`}>
    Scholar<span className={inverse ? "text-[#efb844]" : "text-[#996408]"}>.</span>name
  </span>;
}

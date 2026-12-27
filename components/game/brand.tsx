import Image from "next/image";

export function Logo() {
  return (
    <Image
      unoptimized
      loading="eager"
      className="marquee-logo"
      src="/christmas-feud.svg"
      width={900}
      height={448}
      alt="Christmas Feud"
    />
  );
}

export function HomeLink({games = false}: {games?: boolean}) {
  return (
    <a className="wordmark" href={games ? "/#my-games" : "/"} aria-label={games ? "Christmas Feud home, My Games" : "Christmas Feud home"}>
      <Image unoptimized loading="eager" src="/favicon.svg" width={36} height={36} alt="" />
      <span>Christmas <b>Feud</b></span>
    </a>
  );
}

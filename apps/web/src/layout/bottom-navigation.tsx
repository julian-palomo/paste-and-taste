import type { Language, Messages } from "../i18n/i18n.ts";

// The bottom navigation of a signed-in app screen: the places that exist,
// each an icon over its label and its share of the bar, the current one on
// the soft green pill. It shows only the places built so far; Cocinar and Mi
// gente join when they exist, so it must hold four. A pill floating over the
// bottom of the page (DESIGN.md, section 5): 56 px tall, 14 px above the
// bottom edge and its safe area, as wide as the page's column less 16 px and
// the side insets, so a phone gets the screen and a desktop the column. The
// wrapper as wide as the window lets taps through to the page beside the
// bar. The layout keeps the page's last thing and a focused field clear of it.
export function BottomNavigation({
  lang,
  messages,
  current,
}: {
  lang: Language;
  messages: Messages;
  current: "recipes" | "none";
}) {
  const places = [
    { key: "recipes", href: `/${lang}/recipes`, label: messages.navigationRecipes, icon: <Book /> },
    { key: "add", href: `/${lang}/recipes/new`, label: messages.navigationAdd, icon: <Plus /> },
  ];
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-float">
      <div className="mx-auto max-w-3xl px-page">
        <nav
          aria-label={messages.navigationLabel}
          className="pointer-events-auto h-bar rounded-control bg-surface-raised shadow-float"
        >
          <ul className="flex h-full items-center gap-1 p-1">
            {places.map((place) => {
              const isCurrent = place.key === current;
              return (
                <li key={place.key} className="flex-1">
                  <a
                    href={place.href}
                    aria-current={isCurrent ? "page" : undefined}
                    className={`flex h-touch flex-col items-center justify-center rounded-control text-label font-bold transition-colors ${
                      isCurrent
                        ? "bg-accent-soft text-on-accent-soft"
                        : "text-text-muted hover:text-text"
                    }`}
                  >
                    {place.icon}
                    {place.label}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </div>
  );
}

// Two flat shapes for the bar, not food: a recipe book and a plus.
function Book() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6 fill-current">
      <path d="M5 3.5A1.5 1.5 0 0 1 6.5 2H19v16H6.5a1.5 1.5 0 0 0 0 3H19v1H6.5A2.5 2.5 0 0 1 4 19.5v-15A1.5 1.5 0 0 1 5 3.5Zm4 3v2h7v-2H9Z" />
    </svg>
  );
}

function Plus() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6 fill-current">
      <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm1 5v4h4v2h-4v4h-2v-4H7v-2h4V7h2Z" />
    </svg>
  );
}

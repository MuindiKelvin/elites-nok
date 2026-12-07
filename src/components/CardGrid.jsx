/**
 * Card layout shared by the list screens (All records, Users, System logs). Replaces the old tables.
 *   <CardGrid empty={message-or-null}>  one <div className="user-card data-card"> per item  </CardGrid>
 *   <Fact label="Edits">2 / 3</Fact>    a small label + value pair; put several inside <div className="facts">.
 * The grid adapts by itself: 1 column on phones, 2 or 3 on wider screens. Paging stays with <Pager> (10 per page).
 */
export default function CardGrid({ empty = null, children }) {
  if (empty) return <div className="text-center text-muted py-4 px-3">{empty}</div>;
  return <div className="card-grid">{children}</div>;
}

const isBlank = (v) => v === undefined || v === null || v === '' || v === false;

/** `wide` makes the fact span the whole row (long text such as log details). 0 is shown as 0, not as a dash. */
export function Fact({ label, wide = false, children }) {
  return (
    <div className={wide ? 'fact-wide' : undefined}>
      <div className="fact-label">{label}</div>
      <div className="fact-value">{isBlank(children) ? '—' : children}</div>
    </div>
  );
}

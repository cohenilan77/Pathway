import React from 'react';

export default function EssayExample() {
  return (
    <figure className="pp-example">
      <figcaption><b>Example</b> Invented text, to show what a review looks like.</figcaption>
      <div>
        <p>In my second year at the bakery cooperative I took over the weekend rota. <mark>I improved the process a lot</mark> and the team was happier.</p>
        <p className="pp-example-note"><b>Advisor note</b>This says it got better, but not how. What changed, and how would a reader know? Add the detail only if it is true.</p>
      </div>
    </figure>
  );
}

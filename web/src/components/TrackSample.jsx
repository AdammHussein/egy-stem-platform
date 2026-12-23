import "../styles/home.css";

/** What each track looks like to its students: block code for kids, Arduino code for STEM schools. */
export default function TrackSample({ track }) {
  if (track === "kids") {
    return (
      <div className="sample blocks" dir="ltr" aria-hidden="true">
        <span className="b-start">when start clicked</span>
        <span className="b-loop">repeat <i>4</i></span>
        <span className="b-move">move <i>10</i> steps</span>
        <span className="b-turn">turn <i>90</i> degrees</span>
      </div>
    );
  }
  return (
    <pre className="sample code" dir="ltr" aria-hidden="true">
      <b>void</b>{" loop() {\n  "}<b>int</b>{" cm = readDistance();\n  "}<b>if</b>{" (cm < "}<em>20</em>{") turnLeft();\n  "}<b>else</b>{" moveForward();\n}"}
    </pre>
  );
}

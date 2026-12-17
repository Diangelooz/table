import { goBack, navigate } from "../router";
import { legalDocs, legalList, type LegalKey } from "../legal";
import { Icon, ScreenHeader } from "../ui";

const blurbs: Record<LegalKey, string> = {
  terms: "Terms of use.",
  privacy: "What we collect and why.",
  guidelines: "Rules for posts and comments.",
  "food-safety": "Temperatures, allergens, banned practices.",
};

export default function Legal({ id }: { id?: string }) {
  const key = (id ?? "") as LegalKey;
  const doc = legalDocs[key];

  if (!doc) {
    return (
      <div className="screen legal-screen">
        <ScreenHeader title="Legal" onBack={() => goBack("settings")} />
        <div className="settings-body">
          {legalList.map((item) => {
            const entry = legalDocs[item];
            return (
              <button key={item} className="legal-link" onClick={() => navigate(`legal/${item}`)}>
                <span>
                  <strong>{entry.title}</strong>
                  <span className="muted small">{blurbs[item]}</span>
                </span>
                <Icon name="chevron" size={15} />
              </button>
            );
          })}
          <p className="fine-print">
            Last updated {legalDocs.terms.updated}. Have a lawyer review these before a public launch.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="screen legal-screen">
      <ScreenHeader title={doc.title} onBack={() => goBack("legal")} />
      <article className="legal-doc">
        <span className="eyebrow">Last updated {doc.updated}</span>
        <p className="legal-intro">{doc.intro}</p>
        {doc.sections.map((section) => (
          <section key={section.heading}>
            <h2>{section.heading}</h2>
            {section.body.map((paragraph, index) =>
              paragraph.startsWith("- ") ? (
                <ul key={index}>
                  <li>{paragraph.slice(2)}</li>
                </ul>
              ) : (
                <p key={index}>{paragraph}</p>
              ),
            )}
          </section>
        ))}
        <div className="legal-foot">
          <button className="btn btn-ghost btn-block" onClick={() => navigate("settings")}>
            Back to settings
          </button>
        </div>
      </article>
    </div>
  );
}

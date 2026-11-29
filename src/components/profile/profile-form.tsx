import { SlidersHorizontal, Sparkles } from "lucide-react";
import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { ACTIVITIES, BUDGETS, COMMUTES, DEFAULT_PROFILE } from "@/lib/constants";
import type { Profile } from "@/lib/schemas";

function Options({ options }: { options: Record<string, string> }) {
  return Object.entries(options).map(([value, label]) => <option key={value} value={value}>{label}</option>);
}

export function ProfileForm({ profile, onChange, onGenerate, busy, error }: {
  profile: Profile;
  onChange: (profile: Profile) => void;
  onGenerate: () => void;
  busy: boolean;
  error: string;
}) {
  function update<Field extends keyof Profile>(field: Field, value: Profile[Field]) {
    onChange({ ...profile, [field]: value });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onGenerate();
  }

  return (
    <section className="panel profile-card" aria-labelledby="profile-heading">
      <div className="panel-heading"><h2 id="profile-heading"><SlidersHorizontal aria-hidden="true" size={20} /> Lifestyle profile</h2></div>
      <p className="section-description">Tell us about your household and daily routine.</p>
      <form className="profile-form" onSubmit={submit}>
        <div className="form-row">
          <label htmlFor="household">Household size</label>
          <select id="household" name="householdSize" autoComplete="off" value={profile.householdSize} onChange={(event) => update("householdSize", Number(event.target.value))}>
            {Array.from({ length: 20 }, (_, index) => <option value={index + 1} key={index}>{index + 1} {index === 0 ? "person" : "people"}</option>)}
          </select>
        </div>
        <fieldset className="form-row checkbox-row">
          <legend>In the household</legend>
          <div className="checkboxes">
            <label><input type="checkbox" name="children" autoComplete="off" checked={profile.children} onChange={(event) => update("children", event.target.checked)} /> Children</label>
            <label><input type="checkbox" name="olderAdults" autoComplete="off" checked={profile.olderAdults} onChange={(event) => update("olderAdults", event.target.checked)} /> Older adults</label>
          </div>
        </fieldset>
        <div className="form-row">
          <label htmlFor="commute">Commute</label>
          <div className="paired-fields">
            <select id="commute" name="commute" autoComplete="off" value={profile.commute} onChange={(event) => onChange({
              ...profile, commute: event.target.value as Profile["commute"], commuteTime: profile.commuteTime || DEFAULT_PROFILE.commuteTime,
            })}><Options options={COMMUTES} /></select>
            {profile.commute !== "home" && <input aria-label="Usual commute time" name="commuteTime" autoComplete="off" type="time" required value={profile.commuteTime} onChange={(event) => update("commuteTime", event.target.value)} />}
          </div>
        </div>
        <div className="form-row">
          <label htmlFor="activity">Outdoor activity</label>
          <div className="paired-fields">
            <select id="activity" name="activity" autoComplete="off" value={profile.activity} onChange={(event) => onChange({
              ...profile, activity: event.target.value as Profile["activity"], activityTime: profile.activityTime || DEFAULT_PROFILE.activityTime,
            })}><Options options={ACTIVITIES} /></select>
            {profile.activity !== "none" && <input aria-label="Usual activity time" name="activityTime" autoComplete="off" type="time" required value={profile.activityTime} onChange={(event) => update("activityTime", event.target.value)} />}
          </div>
        </div>
        <div className="form-row">
          <label htmlFor="budget">Budget</label>
          <select id="budget" name="budget" autoComplete="off" value={profile.budget} onChange={(event) => update("budget", event.target.value as Profile["budget"])}><Options options={BUDGETS} /></select>
        </div>
        <fieldset className="form-row checkbox-row">
          <legend>Already at home</legend>
          <div className="checkboxes">
            <label><input type="checkbox" name="exhaustFan" autoComplete="off" checked={profile.exhaustFan} onChange={(event) => update("exhaustFan", event.target.checked)} /> Vented hood</label>
            <label><input type="checkbox" name="purifier" autoComplete="off" checked={profile.purifier} onChange={(event) => update("purifier", event.target.checked)} /> Air purifier</label>
          </div>
        </fieldset>
        <Button type="submit" className="generate-button" disabled={busy}><Sparkles aria-hidden="true" size={18} /> {busy ? "Generating your plan…" : "Generate my plan"}</Button>
        {error && <p className="error" role="alert">{error}</p>}
      </form>
      <p className="profile-note">Your preferences are saved in this browser.</p>
    </section>
  );
}

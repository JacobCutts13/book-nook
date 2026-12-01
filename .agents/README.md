These Supervisor skills are adapted from Lauren Tan’s [pstack](https://github.com/cursor/plugins/tree/43fc4fd50d73f4f32cca95cf8563a4c7b24b80c9/pstack) under the adjacent MIT license. The verification skill paths use this checkout’s `.agents/skills/` directory. Use the creation skill to write a project verification guide and the maintenance skill to check an existing guide against the app. The two principle skills cover recurring corrections and behavioral tests. The local pre-push hook and CI both run `npm test`.

Use the [Supervisor verification skill](skills/verify-supervisor/SKILL.md) for current feature coverage. CI also builds the deployable artifacts.

For upstream updates, compare the four adapted skills with the pinned pstack revision linked above. Port relevant changes in a reviewable diff, preserve checkout-specific paths, and update the revision when the port is verified. Supervisor’s own feature map tracks this app’s behavior independently of upstream releases.

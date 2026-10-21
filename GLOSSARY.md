# Handsfree voice

Handsfree lets a user operate bb through a voice call and control that call from several places.

## Language

**Surface**:
A place where Handsfree presents controls or content, such as the composer, orb, footer disclosure, or Handsfree page. Several surfaces can share one realm.
_Avoid_: realm as a synonym for surface

**Realm**:
The execution context containing a Handsfree voice instance. Separate app windows or webviews can have separate realms; opening another surface does not itself imply another realm.

**Owner**:
The realm holding the voice call and its microphone and playback resources.

**Mirror**:
A realm reflecting another realm's call state and relaying controls to its owner.

**Binding**:
The local bb context and capabilities available to voice actions. A composer binding includes access to its draft; a fallback binding supplies context without claiming a composer.

**Disclosure**:
A temporary panel revealed by a control. Closing a disclosure hides controls without ending the voice call.

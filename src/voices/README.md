# Voices

`lines.json` holds every line: who says it, when, in what mood, and the words, which are also the caption. `tools/make_voices.py` speaks them and adds the acting. To change a joke, edit the text there and run the tool again.

Each moment has two or three lines, saved as `person-moment-number.mp3`.

| Name | Said when |
|---|---|
| `greet` | They sit down |
| `foul`, `oops` | You, or they, pocket the striker |
| `queen` | They cover the queen |
| `close` | You have one coin left |
| `streak` | They pocket three in a row |
| `win`, `lose` | They win, or lose |

## Credits

Speech made with [Piper](https://github.com/OHF-Voice/piper1-gpl), then reshaped with [Praat](https://www.praat.org). Men: `ne_NP-chitwan-medium`, CC0. The boy and the grandmother: `ne_NP-google-medium`, trained on [OpenSLR 43](https://www.openslr.org/43/), CC BY-SA 4.0.

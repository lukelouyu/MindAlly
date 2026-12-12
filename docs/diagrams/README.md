# MindAlly diagrams

PlantUML sources for the [Developer Guide](../DeveloperGuide.md). Every diagram includes `style.puml` for a shared look.
Rendered images go in [`../images/`](../images) with the same name as `.png`.

| Diagram | Kind | Shows |
| --- | --- | --- |
| [ArchitectureDiagram](ArchitectureDiagram.puml) | Component | Browser, server modules, SQLite and the optional Claude API |
| [ServerClassDiagram](ServerClassDiagram.puml) | Class | Server modules, their main functions and dependencies |
| [PracticeRoomClassDiagram](PracticeRoomClassDiagram.puml) | Class | The in-memory room, seats, messages and the state sent to clients |
| [ClientClassDiagram](ClientClassDiagram.puml) | Class | React screens and which screen contains which |
| [SessionStateDiagram](SessionStateDiagram.puml) | State | The practice session state machine |
| [StartPracticeSequence](StartPracticeSequence.puml) | Sequence | Friend Mode create, join, gates and start |
| [SendMessageSequence](SendMessageSequence.puml) | Sequence | A chat message through the safety pipeline |
| [AiHintSequence](AiHintSequence.puml) | Sequence | An AI Hint with support suggestions and fallback |
| [SignInSequence](SignInSequence.puml) | Sequence | Account sign-in with lockout and equal-time refusal |

## Rendering

Needs Java and `plantuml.jar` ([plantuml.com/download](https://plantuml.com/download)). Graphviz is not needed: the class,
component and state diagrams use PlantUML's built-in `smetana` layout. From this folder:

```powershell
java -jar plantuml.jar -tpng -o ../images *.puml
```

In VS Code or IntelliJ, a PlantUML plugin previews a `.puml` file as you edit it.

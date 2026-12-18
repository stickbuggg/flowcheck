This is a project I did for a class called "AI for Engineers". I'm not super proud of it to be honest, but I think it's good to have here as a journal entry!

The main idea is:

- Fluid systems are really complicated, 
- If you overlook anything during the design process, you could end up with a very dangerous system,
- The things you need to do to make a system safe are sort of deterministic. (Sort of.)

FlowCheck takes your P&ID, converts it to a directed graph, and applies rule-based safety checks based on NASA literature.

It also retrieves relevant design guidelines from that literature, for human review.

Finally, it suggests abort conditions, e.g. to safe the system in the case of backflow.

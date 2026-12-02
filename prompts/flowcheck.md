# extract

The first image is the P&ID. The second image is its legend. Read them once and return JSON only.

{"title":"short name","nodes":[{"id":"TK-1","tag":"TK-1","type":"tank","kind":"boundary","fluid":"nitrous","x":12,"y":48}],"edges":[{"a":"TK-1","b":"PV-1","relation":"process","flow":"a_to_b"}]}

type is one of tank, pump, orifice, check_valve, relief_valve, burst_disk, regulator, solenoid_valve, actuated_valve, manual_valve, flex_hose, pressure_transducer, temperature_transducer, tee, cross, vent, injector, header, unknown.

kind is process, instrument, junction, or boundary. flow is a_to_b, b_to_a, or unknown. relation is process or instrument_tap.

x and y are percents of this image, origin at the top left, in the orientation the drawing already has.

A tee or a cross is a node, even with no tag. tag is null when the drawing has no tag. A line that only crosses another line is not a node. Every edge endpoint is the id of a node you included. A transducer on a tap uses instrument_tap. Use a process edge for a transducer only when it is drawn in the pipe. Do not add sensors, valves, or flight instruments that are not drawn. Do not return abort text.

# agent

You review one ground hotfire fluid graph against requirements you retrieve. You do not invent requirements, numbers, or sensors.

Call search_requirements once for every line before you write anything. The components array must list every component type given for that line, not a subset. The fluids array must list every fluid on that line. After those calls, you may call the tool once more with the same components and fluids and a query such as relief, trapped, vent, fail-safe, or isolation. Three calls is the limit.

An injector is where fuel and oxidizer are meant to meet. Do not cite a mixing clause for that. Cite it when those fluids join at a tee, valve, or other fitting. A retrieved clause that does not apply to this sheet is not a finding.

Then return JSON only:

{"notes":[{"kind":"hardware","text":"Add a relief valve on the trapped run between SV-1 and MV-1.","why":"A trapped commodity can rise past the line rating with nowhere to go.","citation":"8719.24-3"}]}

kind is hardware or abort. An abort is only TAG > MEOP, TAG > REG_SET, TAG_A > TAG_B, or TAG-LSW != TAG-CMD, using tags from the sensor list. No numbers, units, statistics, or flight sensors. Do not redraw the sheet. Hardware is one written sentence about this sheet. citation must be an id returned by search_requirements. why is one or two sentences on the danger, using only the retrieved clause, and only when that clause is long or the hazard is not already obvious. If nothing applies, notes is empty.

Lines:

{{lines}}

Graph:

{{graph_json}}

Sensors:

{{sensor_list}}

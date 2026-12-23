-- Removes the nodes and links made for the added tables. The records themselves are not touched.
delete from core.graph_edges e using ident.things t, core.node_sources n
 where t.thing_uuid in (e.from_uuid, e.to_uuid) and n.private_links and t.home_table = 'horsegpt.' || n.home_table;
delete from ident.things t using core.node_sources n where n.private_links and t.home_table = 'horsegpt.' || n.home_table;

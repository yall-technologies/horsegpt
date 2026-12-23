-- Removes the added pathways and the links they made.
delete from core.graph_edges e using core.graph_pathways p
 where split_part(e.metadata ->> 'link_key', ':', 1) = p.pathway_key and p.privacy_gate = 'private' and p.pathway_key like '%\_\_%';
delete from core.graph_pathways where privacy_gate = 'private' and pathway_key like '%\_\_%';
update core.graph_pathways set to_columns = array_remove(to_columns, 'typed_name_uuid') where source_table = 'animal_ties';

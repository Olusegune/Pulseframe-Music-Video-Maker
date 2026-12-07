"""Saved design -> actual image request, using local fixtures and fake provider only."""
import json
import pytest
from PIL import Image
from pulseframe_analysis import library, refgen, render as R
from tests.test_refgen import _fake_manifest

@pytest.fixture
def character(tmp_path):
    (tmp_path/'project.json').write_text(json.dumps({'look': {'style': 'claymation'}, 'routing': {'mode':'balanced'}}))
    Image.new('RGB',(120,80),'red').save(tmp_path/'sheet.png')
    d=str(tmp_path)
    library.upsert(d,{'id':'c1','kind':'character','name':'Ada','files':['sheet.png']})
    library.set_proportions(d,'c1',{},'Extra long arms and legs, small head.')
    return d

def test_description_uses_style_and_saved_proportions_with_sheet(character):
    c=refgen.prompt_candidates(character,{'c1':{'text':'Full character turnaround sheet of Ada'}})[0]
    assert c['refs'][0]['path']=='sheet.png'
    assert 'plasticine' in c['prompt']
    assert 'Extra long arms and legs' in c['prompt']
    assert "override the reference picture's anatomy" in c['prompt']
    own=refgen.prompt_candidates(character,{'c1':{'text':'Ada','use_style':False,'use_proportions':False}})[0]
    assert 'plasticine' not in own['prompt'] and 'Extra long arms' not in own['prompt']

def test_restyle_and_views_apply_targets_instead_of_freezing_reference_anatomy(character):
    c=next(c for c in refgen.candidates(character,restyle=['c1']) if c['id']=='c1')
    assert 'Target body and face proportions' in c['prompt']
    assert 'proportions of the design' not in c['refs'][0]['label']
    v=refgen.view_candidates(character,['view_front__c1'])[0]
    assert 'Target art style' in v['prompt'] and 'Extra long arms' in v['prompt']

def test_actual_payload_includes_reference_instructions(character,monkeypatch):
    c=refgen.prompt_candidates(character,{'c1':{'text':'Character sheet of Ada'}})[0]
    monkeypatch.setattr(R,'_uploaded',lambda *a:[{'url':'https://test.invalid/sheet.png'}])
    m=_fake_manifest('kie','fake/model')
    payload=refgen.build_payload(character,None,{'asset_prompt':c['prompt'],'asset_refs':c['refs']},m)
    assert payload['image_urls']==['https://test.invalid/sheet.png']
    assert 'target style and proportions' in payload['prompt']
    assert 'Extra long arms' in payload['prompt']

def test_text_only_model_is_rejected_before_a_restyle_can_be_queued(character,monkeypatch):
    m=_fake_manifest('kie','fake/model');m['roles'].pop('ref_images')
    monkeypatch.setattr(R,'manifest',lambda *a,**kw:m)
    with pytest.raises(SystemExit,match='cannot use reference pictures'):
        refgen.estimate(character,['c1'],'kie','fake/model',restyle=['c1'])
    assert R.Store(character).jobs==[]

def test_missing_reference_is_not_silently_dropped(character):
    with pytest.raises(SystemExit,match='reference picture is missing'):
        refgen.build_payload(character,None,{'asset_prompt':'Ada','asset_refs':[{'path':'gone.png','label':'Ada'}]},_fake_manifest('kie','fake/model'))

def test_sheet_layout_requests_large_consistent_views(character):
    c=refgen.prompt_candidates(character,{'c1':{'text':'Ada','layout':'sheet'}})[0]
    assert 'large full-body front, side and back views' in c['prompt']
    assert 'same recognizable character and target proportions' in c['prompt']

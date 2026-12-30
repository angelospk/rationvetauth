#!/usr/bin/env python3
"""Independent scipy LP audit for the v2 workbook.

This script does not import the TypeScript solver or the study runner. It reads
Inputs, Scenarios, Cases and Compositions from the generated workbook, solves
all 21 rows with scipy.optimize.linprog, and checks objective/cost-cap and
composition agreement. It also reports whether an optimal face has non-trivial
coordinate ranges.
"""
from __future__ import annotations
import math, sys
from pathlib import Path
import openpyxl
import numpy as np
from scipy.optimize import linprog

DEFAULT = Path(__file__).resolve().parent.parent / 'data/recoverable-study/2026-10-v2/recoverable-study-21-cases-PROVISIONAL.xlsx'
EPS = 2e-6

def norm(v): return '' if v is None else str(v).strip()
def num(v, label):
    if isinstance(v, bool) or not isinstance(v, (int,float)): raise AssertionError(f'{label}: expected number, got {v!r}')
    return float(v)
def close(a,b,tol=2e-4): return math.isclose(float(a),float(b),rel_tol=1e-7,abs_tol=tol)

def table(ws, header):
    for i in range(1,ws.max_row+1):
        if norm(ws.cell(i,1).value)!=header: continue
        heads=[norm(ws.cell(i,j).value) for j in range(1,ws.max_column+1) if norm(ws.cell(i,j).value)]
        # preserve the actual columns for sparse rows
        cols=[j for j in range(1,ws.max_column+1) if norm(ws.cell(i,j).value)]
        out=[]; r=i+1
        while r<=ws.max_row:
            vals=[ws.cell(r,j).value for j in cols]
            if all(norm(v)=='' for v in vals): break
            out.append(dict(zip(heads,vals))); r+=1
        return out,heads
    raise AssertionError(f'missing table {header} in {ws.title}')

def solve_lp(c,Aub,bub,Aeq,beq,bounds):
    r=linprog(c,A_ub=np.asarray(Aub) if Aub else None,b_ub=np.asarray(bub) if bub else None,A_eq=np.asarray(Aeq) if Aeq else None,b_eq=np.asarray(beq) if beq else None,bounds=bounds,method='highs')
    if not r.success: raise AssertionError(f'linprog infeasible/failure: {r.message}')
    return r

def optimal_face_span(c, r, Aub, bub, Aeq, beq, bounds, objective_tol=1e-7):
    # Add an objective band. A wide span means the LP has alternative optima.
    val=float(c@r.x)
    aub=list(Aub)+[list(c),list(-np.asarray(c))]
    bub=list(bub)+[val+objective_tol,-val+objective_tol]
    spans=[]
    for i in range(len(c)):
        ci=np.zeros(len(c)); ci[i]=1
        lo=solve_lp(ci,aub,bub,Aeq,beq,bounds).fun
        hi=-solve_lp(-ci,aub,bub,Aeq,beq,bounds).fun
        spans.append(hi-lo)
    return max(spans,default=0.0), spans

def main(path):
    wb=openpyxl.load_workbook(path,data_only=True)
    if wb.sheetnames!=['Inputs','Scenarios','Cases','Compositions','Checks','Sources','Sensitivity']:
        raise AssertionError(f'wrong sheets {wb.sheetnames}')
    inp=wb['Inputs']; params,_=table(inp,'Parameter'); params={norm(x['Parameter']):x for x in params}
    W=num(params['batchKg']['Value'],'batchKg')
    reqrows,_=table(inp,'Requirement')
    reqs={norm(x['Requirement']): {'type':norm(x['Type']),'value':num(x['Effective value'],norm(x['Requirement']))} for x in reqrows}
    feedrows,feedheads=table(inp,'Feed')
    feeds=[]
    for row in feedrows:
        title=norm(row['Feed']); nutrients={}
        for req in reqs:
            h=next((h for h in feedheads if h==req or h.startswith(req+' ')),None)
            if h is None: raise AssertionError(f'{title} missing {req}')
            nutrients[req]=num(row[h],f'{title} {req}')
        feeds.append({'title':title,'price':num(row['Price EUR/kg'],title),'fp':num(row['Footprint kg CO2-eq/kg'],title),'lo':num(row['Limit low %'],title),'hi':num(row['Limit high %'],title),'nutrients':nutrients})
    n=len(feeds); titles=[f['title'] for f in feeds]
    scen,_=table(wb['Scenarios'],'case_id'); scenarios={norm(r['case_id']):r for r in scen}
    cases,_=table(wb['Cases'],'case_id'); cases={norm(r['case_id']):r for r in cases}
    comps,_=table(wb['Compositions'],'case_id'); comps={norm(r['case_id']):r for r in comps}
    if len(cases)!=21 or len(comps)!=21: raise AssertionError('expected exactly 21 cases and compositions')
    start_ids={norm(r['start_ration']):norm(r['case_id']) for r in scen if norm(r['response'])=='STARTING'}
    start_x={name:np.array([num(comps[cid][t],f'{cid}/{t}') for t in titles]) for name,cid in start_ids.items()}
    start_fp={name:float(sum(f['fp']*x for f,x in zip(feeds,start_x[name]))) for name in start_x}
    midpoint=(start_fp['MIN_COST']+start_fp['MIN_FOOTPRINT'])/2
    price_shock=1.0; target=None; availability_target=None; availability_factor=None
    shockrows,_=table(inp,'Shock')
    for row in shockrows:
        sid=norm(row['Shock']); par=norm(row['Parameter'])
        if sid=='PRICE_SHOCK' and par=='price_multiplier': price_shock=num(row['Value'],sid); target=norm(row['Feed'])
        if sid=='AVAILABILITY_SHOCK' and par=='rule_factor': availability_factor=num(row['Value'],sid)
        if sid=='AVAILABILITY_SHOCK' and par=='effective_max_inclusion_pct': availability_target=norm(row['Feed'])
    if target is None: raise AssertionError('missing price shock')
    target_i=titles.index(target)
    checked=0; alternative=[]
    for cid,case in cases.items():
        meta=scenarios[cid]; start=norm(meta['start_ration']); shock=norm(meta['shock']); response=norm(meta['response'])
        x_given=np.array([num(comps[cid][t],f'{cid}/{t}') for t in titles])
        price=np.array([f['price'] for f in feeds]);
        if shock=='PRICE_SHOCK': price[target_i]*=price_shock
        bounds=[(f['lo']/100*W,f['hi']/100*W) for f in feeds]
        Aub=[]; bub=[]; Aeq=[np.ones(n)]; beq=[W]
        for req,rr in reqs.items():
            if rr['type']=='any': continue
            coeff=np.array([f['nutrients'][req] for f in feeds])
            if rr['type']=='>': Aub.append(-coeff); bub.append(-rr['value']*W)
            elif rr['type']=='<': Aub.append(coeff); bub.append(rr['value']*W)
            elif rr['type']=='=': Aeq.append(coeff); beq.append(rr['value']*W)
        if shock=='AVAILABILITY_SHOCK':
            if availability_factor is None: raise AssertionError('missing availability rule factor')
            availability_i=titles.index(availability_target or target)
            bounds[availability_i]=(bounds[availability_i][0],bounds[availability_i][1]*availability_factor)
        cap=num(case['footprint_cap_kg_co2e_per_t'],f'{cid} fp cap') if response!='STARTING' else None
        if response!='STARTING':
            Aub.append(np.array([f['fp'] for f in feeds])); bub.append(cap)
        # unchanged is arithmetic only
        if response=='UNCHANGED':
            if any(float(a @ x_given) > b + 1e-3 for a, b in zip(Aub, bub)):
                raise AssertionError(f'{cid}: unchanged composition violates a constraint')
            if not np.allclose(np.ones(n) @ x_given, W, atol=1e-3):
                raise AssertionError(f'{cid}: unchanged composition does not total 1,000 kg')
            expected_cost = float(price @ x_given)
            if not close(expected_cost, num(case['cost_eur_per_t'], f'{cid} cost')):
                raise AssertionError(f'{cid}: unchanged cost mismatch')
            checked+=1; continue
        if response=='STARTING':
            obj='cost' if start=='MIN_COST' or start=='INTERMEDIATE' else 'fp'
            c=price if obj=='cost' else np.array([f['fp'] for f in feeds])
            if start=='INTERMEDIATE': Aub2=list(Aub)+[np.array([f['fp'] for f in feeds])]; bub2=list(bub)+[midpoint]
            else: Aub2,bub2=Aub,bub
            r=solve_lp(c,Aub2,bub2,Aeq,beq,bounds)
            expected=float(c@x_given)
            if not close(float(c@r.x),expected): raise AssertionError(f'{cid}: objective mismatch {c@r.x} vs {expected}')
            span,_=optimal_face_span(c,r,Aub2,bub2,Aeq,beq,bounds)
            if span>1e-3: alternative.append((cid,span))
            checked+=1; continue
        c=price
        if response=='MIN_COST':
            r=solve_lp(c,Aub,bub,Aeq,beq,bounds)
        elif response=='MIN_CHANGE':
            # variables x,d. d >= |x-reference|. Add cost cap from the case sheet.
            N=2*n; cc=np.r_[np.zeros(n),np.ones(n)]
            A2=[]; b2=[]
            for row,bb in zip(Aub,bub): A2.append(np.r_[row,np.zeros(n)]); b2.append(bb)
            limit=num(case['cost_limit_eur_per_t'],cid)*W/1000
            A2.append(np.r_[price,np.zeros(n)]); b2.append(limit)
            reference = start_x[start]
            for i in range(n):
                up=np.zeros(N); up[i]=1; up[n+i]=-1; A2.append(up); b2.append(reference[i])
                down=np.zeros(N); down[i]=-1; down[n+i]=-1; A2.append(down); b2.append(-reference[i])
            Aeq2=[np.r_[np.ones(n),np.zeros(n)]]; beq2=[W]
            rr=solve_lp(cc,A2,b2,Aeq2,beq2,bounds+[(0,None)]*n)
            r=rr
            if float(price@r.x[:n])>limit+EPS: raise AssertionError(f'{cid}: cost cap')
            span,_=optimal_face_span(cc,r,A2,b2,Aeq2,beq2,bounds+[(0,None)]*n)
            if span>1e-3: alternative.append((cid,span))
        else: raise AssertionError(f'unknown response {response}')
        if response == 'MIN_COST':
            expected_cost = num(case['cost_eur_per_t'], f'{cid} cost') * W / 1000
            if not close(float(price @ r.x[:n]), expected_cost):
                raise AssertionError(f'{cid}: min-cost objective mismatch')
            span,_=optimal_face_span(c,r,Aub,bub,Aeq,beq,bounds)
            if span>1e-3: alternative.append((cid,span))
        else:
            expected_change = num(case['absolute_change_kg_per_t'], f'{cid} change')
            actual_change = float(np.abs(r.x[:n] - start_x[start]).sum())
            if not close(actual_change, expected_change):
                raise AssertionError(f'{cid}: min-change objective mismatch {actual_change} vs {expected_change}')
        if not np.allclose(r.x[:n], x_given, atol=2e-2, rtol=1e-6):
            raise AssertionError(f'{cid}: workbook composition differs from independent optimum')
        checked+=1
    print(f'independent scipy checks: {checked}/21 passed')
    print(f'alternative-optimum coordinate spans > 0.001 kg: {len(alternative)}')
    for item in alternative: print('alternative',item[0],item[1])
    return 0

if __name__=='__main__': raise SystemExit(main(Path(sys.argv[1]).resolve() if len(sys.argv)>1 else DEFAULT))

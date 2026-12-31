---
title: "GICP (Generalized ICP)"
slug: "gicp"
date: "2026-12-31"
createdAt: "2026-12-31T16:56:00+09:00"
category: "Perception"
tags:
  - LiDAR
  - ICP
  - GICP
  - Registration
summary: "두 포인트의 공분산과 마할라노비스 거리. Argoverse 2에서 0.4초와 1초 간격의 정합 결과 비교."
---

**GICP**는 현재 스캔과 기준 스캔 양쪽에서 포인트 주변의 표면 방향을 구해, 방향마다 다른 가중치로 대응 오차를 줄인다.

<dl class="algorithm-io">
<dt>분류</dt><dd>국소 공분산 기반 3D 포인트 클라우드 정합</dd>
<dt>입력</dt><dd>두 포인트 클라우드, 각 포인트의 이웃 또는 공분산, 초기 변환</dd>
<dt>출력</dt><dd>현재 스캔에서 기준 스캔으로의 회전 R과 이동 t</dd>
</dl>

## 두 표면의 방향

[Point-to-Plane ICP](/blog/point-to-plane-icp/)는 기준 포인트에서 구한 법선으로 거리를 잰다. GICP는 현재 포인트 주변도 살펴본다.

- **벽과 벽**　두 면이 평행하면 공통 법선 방향의 오차에 큰 가중치가 붙는다.
- **벽과 바닥**　서로 직교하는 두 면의 접선 방향을 합치면 3차원 전체를 덮는다. 한 방향만 강하게 구속하던 효과가 줄어든다.

두 번째 경우에도 해당 쌍은 계산에 남을 수 있다. 거리 상한과 잘못된 대응을 걸러내는 조건은 별도로 정한다.

<figure class="post-figure post-figure--diagram">

![평행한 두 면의 대응점과 모서리에서 만나는 두 면의 공분산 타원](./surfaces.png)

<figcaption>점선 타원의 긴 축은 표면의 접선 방향이다. 수평면에서는 위아래 오차에, 수직면에서는 좌우 오차에 큰 가중치가 붙는다. <a href="https://www.roboticsproceedings.org/rss05/p21.pdf#page=4">Segal 외, 2009, 그림 1</a></figcaption>
</figure>

## 공분산 모델

포인트 주변의 분포를 주성분으로 분해하고 분산이 가장 작은 방향을 법선 n으로 둔다. 아래 실험은 두 접선 방향의 분산을 1, 법선 방향의 분산을 ε로 설정했다.

```text
C = I − (1 − ε) n nᵀ
```

예를 들어 바닥 법선이 (0, 0, 1)이고 ε = 0.001이면 C의 대각 성분은 (1, 1, 0.001)이다. 같은 방향을 보는 두 바닥을 합치면 (2, 2, 0.002)가 된다. 같은 거리만큼 틀렸을 때 수직 이동의 비용은 수평 이동의 **1,000배**다.

## 마할라노비스 거리

현재 포인트 p와 기준 포인트 q의 공분산을 각각 <code>C_p</code>, <code>C_q</code>로 둔다.

```text
d = Rp + t − q
Σ = C_q + R C_p Rᵀ
E = Σᵢ dᵢᵀ Σᵢ⁻¹ dᵢ
```

1. 두 포인트를 동일한 좌표계에서 비교하기 위해 현재 포인트의 공분산도 R로 회전한다. 평행 이동은 분포의 중심만 바꾼다.
2. 서로 독립인 두 관측의 공분산을 합산한다.
3. 합산한 공분산의 역행렬로 위치 잔차에 가중치를 준다. 이에 따라 분산이 작은 방향의 오차가 자세 보정에 더 크게 반영된다.
4. 자세를 갱신하고 대응점과 가중치를 다시 계산한다. [Open3D 구현](https://github.com/isl-org/Open3D/blob/main/cpp/open3d/pipelines/registration/GeneralizedICP.cpp)

[NDT](/blog/ndt/)도 공분산을 사용한다. GICP는 **대응점 쌍**에 양쪽의 공분산을 결합한다. NDT는 **기준 격자**의 분포에 현재 포인트가 들어맞는 정도를 계산한다.

## 논문의 대응 거리 실험

[Segal·Hähnel·Thrun, *Generalized-ICP* (2009)](https://www.roboticsproceedings.org/rss05/p21.pdf)는 대응 거리 상한을 넓혀 잘못된 대응점이 섞일 때 정합 오차가 얼마나 커지는지 비교했다.

- **조건**　실외 Velodyne 스캔 쌍마다 초기 자세를 10회 변경했다. 각 축의 초기 오차 범위는 이동 ±1.5 m, 회전 ±15°였다.
- **결과**　대응 거리 상한을 키울 때 GICP의 평균 위치 오차가 Point-to-Point, Point-to-Plane보다 완만하게 증가했다. [그림 5(c)](https://www.roboticsproceedings.org/rss05/p21.pdf#page=6)
- **기준 자세**　실험보다 촘촘한 간격으로 스캔을 정합해 얻은 SLAM 궤적을 사용했다. 기준 궤적에도 정합 오차가 남을 수 있다.

<figure class="post-figure post-figure--diagram">

![Velodyne 포인트 15,000개에서 최대 대응 거리별 세 정합 방식의 평균 오차](./distance-limit.png)

<figcaption>대응 거리 상한을 1 m에서 5 m로 늘리면 세 방법의 오차가 모두 증가한다. 이 구간에서 증가 폭이 가장 작은 곡선이 GICP(빨강)다. <a href="https://www.roboticsproceedings.org/rss05/p21.pdf#page=6">Segal 외, 2009, 그림 5c</a></figcaption>
</figure>

## Argoverse 2 비교

아래는 세 정합 방식을 NumPy와 SciPy로 직접 구현한 결과다. [교차로의 첫 스캔](/blog/icp/#실험-조건)을 고정하고 4번과 10번 스캔을 각각 정합했다. 초기 자세는 단위 변환, 복셀 크기는 0.2 m, 대응 거리 상한은 1.5 m다. 두 표면 기반 방식은 최근접점 20개로 법선을 구했다.

<div class="post-compact-table">

| 정합 방식 | 0.4초 | 1.0초 |
| --- | ---: | ---: |
| Point-to-Point | 0.0345 m | 2.6087 m |
| Point-to-Plane | 0.0652 m | 2.4884 m |
| GICP | 0.0344 m | 3.5652 m |

</div>

*위치 오차는 추정 이동 벡터와 기준 이동 벡터 차이의 크기다. 기준 자세는 평가에만 사용했다.*

0.4초 구간에서 GICP와 Point-to-Point의 위치 오차는 거의 같았다. 1초 구간에서는 기준 X 이동량이 **+3.425 m**인데 GICP는 **−0.138 m**를 추정했다. 표면 방향이 비슷한 곳끼리 대응하더라도 실제로 관측한 장소가 다를 수 있다.

여기서는 NumPy로 한 단계씩 선형화하면서 각 단계 안에서는 가중치를 고정했다. 최대 60회, 보정 행렬과 단위 행렬의 차이가 프로베니우스 노름 기준 10⁻⁵ 미만일 때 종료했다.

<details>
<summary>NumPy 재현 코드</summary>

[icp.py](/content/downloads/blog/icp/icp.py)의 `main`에서 `clouds`를 생성한 직후 마지막 for 문을 실행한다. 함수는 main 앞에 둔다.

```python
import numpy as np
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation


def normals(points):
    neighbors = points[cKDTree(points).query(points, k=20)[1]]
    a = neighbors - neighbors.mean(axis=1, keepdims=True)
    return np.linalg.eigh(a.transpose(0, 2, 1) @ a)[1][:, :, 0]

def cov(n):
    return np.eye(3) - 0.999 * n[:, :, None] * n[:, None, :]

def align(p0, q0):
    tree, n0 = cKDTree(q0), normals(q0)
    cp0, cq0 = cov(normals(p0)), cov(n0)
    T = np.eye(4)
    for it in range(60):
        r = T[:3,:3]
        x = p0 @ r.T + T[:3,3]
        distance, index = tree.query(x, distance_upper_bound=1.5)
        ok = np.isfinite(distance)
        p = x[ok]
        ids = index[ok]
        q = q0[ids]
        d = p - q
        cp, cq = cp0[ok], cq0[ids]
        W = np.linalg.inv(cq + r @ cp @ r.T)
        I = np.broadcast_to(np.eye(3), (len(p),3,3))
        J = np.concatenate((np.cross(p[:,None,:], I), I), axis=2)
        JT_W = J.transpose(0,2,1) @ W
        H = (JT_W @ J).sum(axis=0)
        g = (JT_W @ d[:,:,None]).sum(axis=0).ravel()
        step = np.linalg.solve(H, -g)
        S = np.eye(4)
        S[:3,:3] = Rotation.from_rotvec(step[:3]).as_matrix()
        S[:3,3] = step[3:]
        T = S @ T
        stop = np.linalg.norm(S - np.eye(4)) < 1.e-5
        if stop:
            break
    return T


# main() 안에서 실행
for j in (4, 10):
    t = align(voxel(clouds[j]), voxel(clouds[0]))
    ref = reference_poses(root, paths, origin)[j]
    print(j, t[0, 3], np.linalg.norm((t - ref)[:3, 3]))
```

</details>

[Argoverse 2 Sensor, Wilson 외](https://www.argoverse.org/av2) · [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)

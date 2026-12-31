---
title: "Point-to-Plane ICP"
slug: "point-to-plane-icp"
date: "2026-12-31"
createdAt: "2026-12-31T16:55:00+09:00"
category: "Perception"
tags:
  - LiDAR
  - ICP
  - Registration
summary: "대응점의 법선으로 구하는 거리 오차. 벽 한 면에서 결정할 수 있는 자세와 Argoverse 2 스캔 간격별 정합 결과."
---

**Point-to-Plane ICP**는 현재 포인트에서 기준 포인트의 접평면까지 수직 거리를 줄여 두 스캔을 정합한다.

<dl class="algorithm-io">
<dt>분류</dt><dd>표면 법선 기반 3D 포인트 클라우드 정합</dd>
<dt>입력</dt><dd>현재 스캔, 기준 포인트 클라우드와 법선, 초기 변환</dd>
<dt>출력</dt><dd>현재 스캔을 기준 좌표계로 옮기는 회전 R과 이동 t</dd>
</dl>

## 평면 잔차

기준 포인트 q에서 벽에 수직인 단위 벡터를 n, 현재 포인트를 기준 좌표계로 옮긴 위치를 p로 둔다.

- **[Point-to-Point ICP](/blog/icp/)**　두 점 사이의 거리 `‖p − q‖`
- **Point-to-Plane ICP**　법선 방향의 부호 있는 거리 `r = nᵀ(p − q)`

벽이 X = 5 m에 있고 법선이 (1, 0, 0)이라면 X = 5.1 m인 점의 잔차는 0.1 m다. 점을 벽과 평행하게 1 m 옮겨도 잔차는 같다. 두 스캔에서 레이저가 벽의 서로 다른 지점을 찍어도 벽의 위치를 맞출 수 있다.

<figure class="post-figure post-figure--diagram">

![변환한 표면 P의 점에서 기준 표면 Q의 각 접평면까지 측정한 수직 거리](./tangent-planes.png)

<figcaption>아래 그림에서 각 선분은 기준 표면 Q의 접평면이다. P의 각 점에서 이 평면에 수직인 성분만 잔차로 계산한다. <a href="https://graphics.stanford.edu/courses/cs164-10-spring/Handouts/paper_chenmedioni.pdf#page=3">Chen·Medioni, 1991, 그림 2</a></figcaption>
</figure>

## 법선 추정

1. 기준 포인트 q의 이웃을 찾고 좌표의 평균을 뺀다.
2. 이웃 좌표로 공분산 행렬을 구한다.
3. 가장 작은 고윳값에 해당하는 고유벡터를 법선으로 사용한다.

모서리에서 이웃 범위를 너무 넓히면 서로 다른 면의 포인트가 섞인다. 반대로 이웃이 일직선에 가까우면 법선 방향을 하나로 정하기 어렵다.

## 자세 갱신

현재 자세에 작은 회전 δω와 이동 δt를 적용하면 포인트는 약 `δω × p + δt`만큼 움직인다. 각 대응 쌍에서 구한 잔차와 자코비안을 쌓아 최소제곱 문제를 푼다. [Open3D 구현](https://github.com/isl-org/Open3D/blob/main/cpp/open3d/pipelines/registration/TransformationEstimation.cpp)

```text
Jᵢ = [(pᵢ × nᵢ)ᵀ  nᵢᵀ]
δ  = [δω, δt]ᵀ
Jδ ≈ −r
```

갱신한 자세에서 최근접점을 다시 찾는다. 대응점 검색에는 3차원 거리를 쓰고, 자세 갱신에는 평면 잔차를 쓴다.

### 벽과 바닥의 제약

- **벽 한 면**　벽을 따라 움직이는 두 방향과 법선 주위 회전은 평면 잔차만으로 결정할 수 없다.
- **옆 벽과 바닥**　두 평면의 교선인 복도 진행 방향의 이동이 남는다.
- **끝 벽**　진행 방향을 향하는 법선이 추가되면서 남은 이동량을 추정할 수 있다.

## 원 논문의 거리 영상 실험

[Chen·Medioni, *Object Modeling by Registration of Multiple Range Images* (1991)](https://graphics.stanford.edu/courses/cs164-10-spring/Handouts/paper_chenmedioni.pdf)는 촬영 각도가 다른 두 거리 영상에서 겹치는 표면을 이용해 물체의 자세를 구했다.

- **대응점**　한쪽 표면의 제어점에서 법선 방향으로 직선을 긋고, 다른 표면과의 교점에 접평면을 구성했다.
- **회전 추정**　모차르트 흉상을 Y축으로 −15° 회전한 실험에서 추정값은 −15.06°였다. 두 번째 물체는 실제 −20°, 추정 −19.75°였다.
- **평가 범위**　회전량을 알고 있는 물체 두 개의 실험이다. 주행 중 이동 거리나 누적 오차는 평가하지 않았다.

<figure class="post-figure post-figure--diagram">

![모차르트 흉상의 정합 영상과 픽셀별 오차, 오차 히스토그램](./mozart-fit.jpg)

<figcaption>왼쪽은 정합 후 첫 번째 거리 영상, 오른쪽은 두 영상의 깊이 차이다. 아래 히스토그램은 두 표면이 겹치는 영역의 오차 분포다. <a href="https://graphics.stanford.edu/courses/cs164-10-spring/Handouts/paper_chenmedioni.pdf#page=5">Chen·Medioni, 1991, 그림 4</a></figcaption>
</figure>

## KinectFusion의 정합 기준

KinectFusion은 새 깊이 영상을 누적 모델에서 렌더링한 깊이 영상에 Point-to-Plane ICP로 맞춘다. 저자들은 테이블 주위를 촬영한 영상에서 정합 기준을 직전 프레임으로 바꿔 궤적과 복원 결과를 비교했다.

<figure class="post-figure">

![KinectFusion에서 테이블 주위를 돌며 직전 프레임 또는 누적 모델에 정합한 카메라 궤적과 표면](./kinectfusion-tracking.png)

<figcaption>(a)에서는 직전 프레임에 맞추면서 오차가 누적돼 궤적이 일찍 꺾였다. 누적 모델에 맞춘 (c)에서는 마지막에 첫 프레임을 다시 입력했을 때 추정 위치가 시작점과 거의 겹쳤다. <a href="https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/ismar2011.pdf#page=8">Newcombe 외, 그림 8</a></figcaption>
</figure>

## Argoverse 2 정합 결과

여기서는 최근접점을 대응점으로 선택하는 방식을 직접 구현했다. [ICP 실험](/blog/icp/#실험-조건)과 같은 교차로에서 0번 스캔을 고정했다. 기준 포인트의 최근접점 20개로 법선을 추정하고 단위 변환에서 시작했다. 각 반복의 이동 오차는 데이터셋의 기준 이동 벡터와 추정 이동 벡터 사이의 거리다.

<div class="post-compact-table">

| 스캔 간격 | 첫 갱신 | 종료 시점 | 갱신 횟수 |
| --- | ---: | ---: | ---: |
| 0.4초 | 0.533 m | 0.065 m | 15 |
| 1.0초 | 3.286 m | 2.488 m | 51 |

</div>

1초 구간의 기준 X 이동량은 3.425 m였다. 추정값은 0.966 m에서 멈췄다. 초기 위치에서 서로 1.5 m 넘게 떨어진 포인트는 대응 후보에서 제외돼, 올바른 대응을 찾지 못해도 갱신량이 작아질 수 있다.

두 스캔의 표면 방향을 모두 반영한 [GICP](/blog/gicp/)도 같은 두 구간에서 비교했다.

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

def align(p0, q0):
    tree, n0 = cKDTree(q0), normals(q0)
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
        n = n0[ids]
        J = np.column_stack([np.cross(p, n), n])
        b = -(n * d).sum(axis=1)
        step = np.linalg.lstsq(J, b, rcond=None)[0]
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

[Rusinkiewicz·Levoy, Efficient Variants of the ICP Algorithm](https://graphics.stanford.edu/papers/fasticp/) · [Argoverse 2 Sensor, Wilson 외](https://www.argoverse.org/av2) · [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)

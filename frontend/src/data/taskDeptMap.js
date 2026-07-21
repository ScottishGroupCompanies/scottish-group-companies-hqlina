/**
 * taskDeptMap.js — Phase G canonical task-type → department mapping.
 *
 * Single source of truth. No component may infer department membership
 * independently. Unknown types are flagged as 'unclassified'.
 *
 * Keys: lowercase fragments matched against task_type, current_stage,
 *       and current_status. First match wins.
 */

export const DEPT_MAP = [
  // Research & SEO
  { match: ['keyword-research', 'keyword_research', 'topic-strategy',
            'topic_strategy', 'research', 'seo-research'],          dept: 'research'       },
  // Writing Studio
  { match: ['blog-writing', 'blog_writing', 'content-editing',
            'content_editing', 'writing', 'drafting', 'editorial-draft'], dept: 'writing'   },
  // Image Studio
  { match: ['image-generation', 'image_generation', 'hero-image',
            'image-editing', 'image'],                              dept: 'image_studio'    },
  // QA Review
  { match: ['seo-qa', 'seo_qa', 'editorial-qa', 'editorial_qa',
            'qa', 'review', 'quality'],                             dept: 'qa'              },
  // Approval Room
  { match: ['waiting_approval', 'needs_approval', 'waiting-approval',
            'approval'],                                            dept: 'approval'        },
  // Publishing
  { match: ['publishing', 'published', 'publish'],                  dept: 'publishing'      },
  // Troubleshooting (always after approval — blocked/failed must not go to publishing)
  { match: ['blocked', 'failed'],                                   dept: 'troubleshooting' },
  // Automation
  { match: ['scheduled', 'automation', 'cron'],                     dept: 'automation'      },
  // Reporting / Deliverables
  { match: ['report', 'deliverable', 'output'],                     dept: 'deliverables'    },
];

/**
 * Map a task or agent to its department ID.
 * @param {string} taskType    e.g. "blog-writing"
 * @param {string} stage       e.g. "keyword-research"
 * @param {string} status      e.g. "blocked"
 * @returns {string}  dept ID or 'unclassified'
 */
export function taskToDept(taskType = '', stage = '', status = '') {
  const haystack = [taskType, stage, status].join(' ').toLowerCase();
  for (const { match, dept } of DEPT_MAP) {
    if (match.some(m => haystack.includes(m))) return dept;
  }
  return 'unclassified';
}

/** Return the dept for an agent object from the normalized view model. */
export function agentToDept(agent) {
  return taskToDept(
    agent.currentTaskType || '',
    agent.currentStage    || '',
    agent.status          || '',
  );
}
